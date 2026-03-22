import { NextResponse } from "next/server"

const IAM_TOKEN_URL = "https://iam.cloud.ibm.com/identity/token"
const SCORING_URL =
  "https://us-south.ml.cloud.ibm.com/ml/v4/deployments/3af1bf8e-8e34-49dd-ac41-1a3a1d872144/ai_service_stream?version=2021-05-01"

type ChatRequestBody = {
  messages?: Array<{
    role?: string
    content?: string
  }>
}

type WatsonxResponse = {
  output?: {
    generic?: Array<{
      text?: string
    }>
  }
  results?: Array<{
    generated_text?: string
  }>
  choices?: Array<{
    index?: number
    message?: {
      role?: string
      content?: string
    }
    delta?: {
      role?: string
      content?: string
    }
    text?: string
  }>
  predictions?: Array<{
    values?: unknown[]
  }>
  messages?: Array<{
    role?: string
    content?: string
  }>
}

type IamTokenError = {
  errorCode?: string
  errorMessage?: string
  error_description?: string
}

function normalizeApiKey(rawValue: string | undefined): string {
  if (!rawValue) return ""

  const trimmed = rawValue.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim()
  }

  return trimmed
}

function extractAssistantText(data: WatsonxResponse): string | null {
  const outputText = data.output?.generic?.map((entry) => entry.text).filter(Boolean).join("\n")
  if (outputText) return outputText

  const generatedText = data.results?.map((entry) => entry.generated_text).filter(Boolean).join("\n")
  if (generatedText) return generatedText

  const choicesText = data.choices
    ?.map((entry) => entry.message?.content ?? entry.delta?.content ?? entry.text)
    .filter(Boolean)
    .join("\n")
  if (choicesText) return choicesText

  const assistantMessages = data.messages
    ?.filter((entry) => entry.role === "assistant" && typeof entry.content === "string")
    .map((entry) => entry.content)
    .join("\n")
  if (assistantMessages) return assistantMessages

  const predictionValues = data.predictions?.[0]?.values
  if (Array.isArray(predictionValues)) {
    const flattened = predictionValues
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .map((value) => (typeof value === "string" ? value : null))
      .filter(Boolean)
      .join("\n")
    if (flattened) return flattened
  }

  return null
}

function extractAssistantTextFromSse(rawText: string): string | null {
  const lines = rawText.split(/\r?\n/)
  const assistantChunks: string[] = []
  const currentDeltaRoleByIndex = new Map<number, string>()

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line.startsWith("data:")) continue

    const payload = line.slice(5).trim()
    if (!payload || payload === "[DONE]") continue

    let parsed: WatsonxResponse
    try {
      parsed = JSON.parse(payload) as WatsonxResponse
    } catch {
      continue
    }

    const choices = parsed.choices ?? []
    for (const choice of choices) {
      const choiceIndex = choice.index ?? 0

      if (choice.delta?.role) {
        currentDeltaRoleByIndex.set(choiceIndex, choice.delta.role)
      }

      const deltaContent = choice.delta?.content
      if (
        typeof deltaContent === "string" &&
        deltaContent.length > 0 &&
        (choice.delta?.role === "assistant" ||
          (choice.delta?.role == null && currentDeltaRoleByIndex.get(choiceIndex) === "assistant"))
      ) {
        assistantChunks.push(deltaContent)
      }

      const messageRole = choice.message?.role
      const messageContent = choice.message?.content
      if (
        typeof messageContent === "string" &&
        messageContent.length > 0 &&
        (messageRole === "assistant" || messageRole == null)
      ) {
        assistantChunks.push(messageContent)
      }
    }
  }

  if (assistantChunks.length === 0) return null
  return assistantChunks.join("")
}

export async function POST(req: Request) {
  const apiKey = normalizeApiKey(
    process.env.WATSONX_API_KEY ?? process.env.WATSONX_APIKEY ?? process.env.API_KEY
  )

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Missing WATSONX_API_KEY in environment. Add a valid IBM Cloud API key (value should start with ApiKey-).",
      },
      { status: 500 }
    )
  }

  let body: ChatRequestBody
  try {
    body = (await req.json()) as ChatRequestBody
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json({ error: "messages array is required." }, { status: 400 })
  }

  const cleanedMessages = body.messages
    .filter(
      (message): message is { role: string; content: string } =>
        typeof message?.role === "string" && typeof message?.content === "string"
    )
    .map((message) => ({ role: message.role, content: message.content }))

  if (cleanedMessages.length === 0) {
    return NextResponse.json({ error: "No valid messages provided." }, { status: 400 })
  }

  const tokenResponse = await fetch(IAM_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "urn:ibm:params:oauth:grant-type:apikey",
      apikey: apiKey,
    }),
    cache: "no-store",
  })

  if (!tokenResponse.ok) {
    const errorText = await tokenResponse.text()

    let parsedTokenError: IamTokenError | null = null
    try {
      parsedTokenError = JSON.parse(errorText) as IamTokenError
    } catch {
      parsedTokenError = null
    }

    const tokenErrorMessage =
      parsedTokenError?.errorMessage ??
      parsedTokenError?.error_description ??
      "Failed to get IAM token."

    if (parsedTokenError?.errorCode === "BXNIM0415E") {
      return NextResponse.json(
        {
          error:
            "IBM IAM rejected WATSONX_API_KEY (BXNIM0415E). The key is invalid, revoked, or from a different account/region. Create a new IBM Cloud API key and update WATSONX_API_KEY.",
          details: errorText,
        },
        { status: 502 }
      )
    }

    return NextResponse.json(
      { error: tokenErrorMessage, details: errorText },
      { status: 502 }
    )
  }

  const tokenJson = (await tokenResponse.json()) as { access_token?: string }
  const accessToken = tokenJson.access_token

  if (!accessToken) {
    return NextResponse.json(
      { error: "IAM token response missing access_token." },
      { status: 502 }
    )
  }

  const scoringResponse = await fetch(SCORING_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json;charset=UTF-8",
    },
    body: JSON.stringify({ messages: cleanedMessages }),
    cache: "no-store",
  })

  const rawText = await scoringResponse.text()
  if (!scoringResponse.ok) {
    return NextResponse.json(
      { error: "watsonx deployment request failed.", details: rawText },
      { status: 502 }
    )
  }

  let parsed: WatsonxResponse
  try {
    parsed = JSON.parse(rawText) as WatsonxResponse
  } catch {
    const streamedAssistantText = extractAssistantTextFromSse(rawText)
    if (streamedAssistantText) {
      return NextResponse.json({ message: streamedAssistantText })
    }

    return NextResponse.json(
      {
        error: "Unable to parse watsonx response as JSON or SSE.",
        details: rawText,
      },
      { status: 502 }
    )
  }

  const assistantMessage = extractAssistantText(parsed)

  if (!assistantMessage) {
    return NextResponse.json(
      { error: "No assistant response text found.", raw: parsed },
      { status: 502 }
    )
  }

  return NextResponse.json({ message: assistantMessage })
}