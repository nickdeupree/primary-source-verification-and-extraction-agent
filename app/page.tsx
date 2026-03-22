"use client"

import { FormEvent, useMemo, useState } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import rehypeSanitize from "rehype-sanitize"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"

type ChatMessage = {
  id: string
  role: "user" | "assistant"
  content: string
}

export default function Page() {
  const [input, setInput] = useState("")
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSend = useMemo(() => input.trim().length > 0, [input])

  function formatAssistantMarkdown(content: string) {
    const result = content.trim()

    const sourceMarker = "Primary Source Verified:"
    const sourceIndex = result.indexOf(sourceMarker)

    let mainText = result
    let sourceText = ""

    if (sourceIndex !== -1) {
      mainText = result.slice(0, sourceIndex).trim()
      sourceText = result.slice(sourceIndex + sourceMarker.length).trim()
    }

    if (mainText.length === 0 && sourceText.length > 0) {
      mainText = ""
    }

    if (mainText && !/^\*\*About:\*\*/i.test(mainText)) {
      mainText = `**About:** ${mainText}`
    }

    if (sourceText.length > 0) {
      sourceText = `**Primary Source Verified:** ${sourceText}`
      return mainText ? `${mainText}\n\n${sourceText}` : sourceText
    }

    return mainText || result
  }

  const onSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const nextMessage = input.trim()
    if (!nextMessage || isLoading) return

    setError(null)

    const userMessage: ChatMessage = {
      id: `${Date.now()}-${messages.length}`,
      role: "user",
      content: nextMessage,
    }

    const nextMessages = [...messages, userMessage]

    setMessages(nextMessages)
    setInput("")

    try {
      setIsLoading(true)

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: nextMessages.map((message) => ({
            role: message.role,
            content: message.content,
          })),
        }),
      })

      const data = (await response.json()) as {
        message?: string
        error?: string
        details?: string
      }

      if (!response.ok || !data.message) {
        const detailText = data.details ? ` ${data.details}` : ""
        throw new Error((data.error ?? "Unable to fetch agent response.") + detailText)
      }

      const assistantText = formatAssistantMarkdown(data.message)

      setMessages((current) => [
        ...current,
        {
          id: `${Date.now()}-assistant-${current.length}`,
          role: "assistant",
          content: assistantText,
        },
      ])
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Something went wrong while contacting the agent."
      )
    } finally {
      setIsLoading(false)
    }
  }

  const onNewChat = () => {
    setMessages([])
    setInput("")
    setError(null)
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col p-4 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">AI Agent Chat</h1>
        <Button variant="outline" onClick={onNewChat}>
          New Chat
        </Button>
      </div>

      <Card className="flex min-h-0 flex-1 flex-col">
        <CardHeader>
          <CardTitle>Chat</CardTitle>
        </CardHeader>

        <CardContent className="flex-1 min-h-0 p-0">
          <ScrollArea className="h-full min-h-0 w-full">
            <div className="space-y-3 p-4">
              {messages.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Start a chat by typing a message below.
                </p>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`w-fit max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                      message.role === "user"
                        ? "ml-auto bg-primary text-primary-foreground"
                        : "mr-auto bg-muted text-foreground"
                    }`}
                  >
                    {message.role === "assistant" ? (
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        rehypePlugins={[rehypeSanitize]}
                        components={{
                          p: ({ children }) => (
                            <p className="m-0 break-words whitespace-pre-wrap text-sm">
                              {children}
                            </p>
                          ),
                        }}
                      >
                        {message.content}
                      </ReactMarkdown>
                    ) : (
                      <span className="break-words whitespace-pre-wrap text-sm">
                        {message.content}
                      </span>
                    )}
                  </div>
                ))
              )}
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Agent is thinking…</p>
              ) : null}
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>
          </ScrollArea>
        </CardContent>

        <CardFooter className="border-t p-3">
          <form onSubmit={onSend} className="flex w-full items-center gap-2">
            <Input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Type your message..."
              disabled={isLoading}
            />
            <Button type="submit" disabled={!canSend || isLoading}>
              Send
            </Button>
          </form>
        </CardFooter>
      </Card>
    </main>
  )
}
