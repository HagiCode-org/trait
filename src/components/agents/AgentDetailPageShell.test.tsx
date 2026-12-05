// @vitest-environment jsdom

import { act, type ComponentProps } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"

import { agentCatalogSnapshot } from "@/data/trait-catalog"
import { buildEntryPayload } from "@/lib/catalog-loader"
import { clearAgentDetailCache } from "@/lib/agent-detail-data"
import { AgentDetailPageShell } from "@/components/agents/AgentDetailPageShell"

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
const item = agentCatalogSnapshot.items.find((entry) => entry.agentId === "architect")!
const payload = buildEntryPayload(item, agentCatalogSnapshot)
const actEnvironment = globalThis as typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean
}

describe("AgentDetailPageShell", () => {
  beforeEach(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
    document.head.innerHTML = [
      '<link rel="canonical" href="https://trait.hagicode.com/agents/architect/" />',
      '<meta property="og:url" content="https://trait.hagicode.com/agents/architect/" />',
    ].join("")
    window.localStorage.clear()
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    })
    window.history.replaceState(null, "", "/agents/architect/")
    clearAgentDetailCache()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    document.head.innerHTML = ""
    vi.restoreAllMocks()
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false
  })

  it("renders the canonical detail heading and markdown body", async () => {
    await renderDetail()

    expect(container.querySelector("h1")?.textContent).toContain("Architect")
    expect(container.textContent).toContain("Software architecture specialist")
  })

  it("loads another language from the per-entry JSON, with a loading state until it arrives", async () => {
    const pagePayload = buildEntryPayload(item, agentCatalogSnapshot, "en")
    let resolveEntry: (response: Response) => void = () => undefined
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveEntry = resolve
        }),
    )
    vi.stubGlobal("fetch", fetchMock)

    await renderDetail({ payload: pagePayload, initialLanguage: "en" })
    act(() => {
      ;(getRequiredElement('[data-detail-language="zh-CN"]') as HTMLElement).click()
    })

    expect(container.querySelector('[data-testid="entry-body-loading"]')).not.toBeNull()
    expect(getRequiredElement('[data-copy-action="raw"]').hasAttribute("disabled")).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith("/data/agents/architect.json")

    await act(async () => {
      resolveEntry(
        new Response(JSON.stringify(buildEntryPayload(item, agentCatalogSnapshot)), {
          status: 200,
        }),
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(container.querySelector('[data-testid="entry-body-loading"]')).toBeNull()
    expect(container.querySelector("h1")?.textContent).toContain("Architect")
    expect(window.location.pathname).toBe("/agents/architect/zh-CN/")
    expect(getRequiredElement('[data-copy-action="raw"]').hasAttribute("disabled")).toBe(false)
  })

  it("shows a failed state with retry when another language cannot load", async () => {
    const pagePayload = buildEntryPayload(item, agentCatalogSnapshot, "en")
    const fetchMock = vi.fn(async () => new Response("nope", { status: 500 }))
    vi.stubGlobal("fetch", fetchMock)

    await renderDetail({ payload: pagePayload, initialLanguage: "en" })
    act(() => {
      ;(getRequiredElement('[data-detail-language="zh-CN"]') as HTMLElement).click()
    })
    await waitForElement('[data-testid="entry-body-failed"]')

    fetchMock.mockImplementationOnce(
      async () =>
        new Response(JSON.stringify(buildEntryPayload(item, agentCatalogSnapshot)), {
          status: 200,
        }),
    )
    await act(async () => {
      ;(getRequiredElement('[data-testid="entry-body-failed"] button') as HTMLElement).click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    await waitForAbsence('[data-testid="entry-body-failed"]')

    expect(container.querySelector("h1")?.textContent).toContain("Architect")
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(3)
  })

  it("honors the route locale over stored preference on a zh-CN deep link", async () => {
    window.localStorage.setItem("trait-ui-locale", "en")

    await renderDetail({
      initialLanguage: "zh-CN",
      initialLocale: "zh-CN",
    })

    expect(document.documentElement.lang).toBe("zh-CN")
    expect((getRequiredElement('[data-locale-select="true"]') as HTMLSelectElement).value).toBe("zh-CN")
    expect(container.textContent).toContain("返回目录")
    expect(container.textContent).toContain("软件架构专家")
  })

  it("switches detail language and canonical path from the header locale switch", async () => {
    await renderDetail({
      initialLanguage: "en",
      initialLocale: "en",
    })

    const localeSelect = getRequiredElement('[data-locale-select="true"]') as HTMLSelectElement
    act(() => {
      localeSelect.value = "zh-CN"
      localeSelect.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(window.location.pathname).toBe("/agents/architect/zh-CN/")
    expect(document.documentElement.lang).toBe("zh-CN")
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("http://localhost:3000/agents/architect/zh-CN/")
    expect(container.textContent).toContain("返回目录")
    expect(container.textContent).toContain("软件架构专家")
  })

  it("switches the active detail language, chrome locale, and canonical path", async () => {
    await renderDetail({
      initialLanguage: "zh-CN",
      initialLocale: "zh-CN",
    })

    const enButton = getRequiredElement('[data-detail-language="en"]') as HTMLAnchorElement
    act(() => {
      enButton.click()
    })

    expect(window.location.pathname).toBe("/agents/architect/")
    expect(document.documentElement.lang).toBe("en")
    expect((getRequiredElement('[data-locale-select="true"]') as HTMLSelectElement).value).toBe("en")
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("http://localhost:3000/agents/architect/")
    expect(container.textContent).toContain("Back to catalog")
  })

  it("updates the canonical path when switching to another supported locale", async () => {
    await renderDetail()

    const zhButton = getRequiredElement('[data-detail-language="zh-CN"]') as HTMLAnchorElement
    act(() => {
      zhButton.click()
    })

    expect(window.location.pathname).toBe("/agents/architect/zh-CN/")
    expect(document.documentElement.lang).toBe("zh-CN")
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("http://localhost:3000/agents/architect/zh-CN/")
    expect(container.textContent).toContain("软件架构专家")
  })

  it("copies the active agent original markdown", async () => {
    await renderDetail()

    const copyOriginalButton = getRequiredElement('[data-copy-action="raw"]') as HTMLButtonElement
    await act(async () => {
      copyOriginalButton.click()
      await Promise.resolve()
    })

    expect(window.navigator.clipboard.writeText).toHaveBeenCalled()
    expect(vi.mocked(window.navigator.clipboard.writeText).mock.calls.at(-1)?.[0]).toContain("# Architect")
    expect(copyOriginalButton.textContent).toBe("Copied")
  })

  it("shows a failure message when copy original cannot use any clipboard path", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"))
    const execCommand = vi.fn().mockReturnValue(false)
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    })
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: execCommand,
    })

    await renderDetail()

    const copyOriginalButton = getRequiredElement('[data-copy-action="raw"]') as HTMLButtonElement
    await act(async () => {
      copyOriginalButton.click()
      await Promise.resolve()
    })

    expect(writeText).toHaveBeenCalled()
    expect(execCommand).toHaveBeenCalledWith("copy")
    expect(copyOriginalButton.textContent).toBe("Copy failed")
  })

  describe("PostHog copy events", () => {
    let capture: ReturnType<typeof vi.fn>

    beforeEach(() => {
      capture = vi.fn()
      ;(window as unknown as { posthog?: unknown }).posthog = {
        __loaded: true,
        capture,
        has_opted_out_capturing: () => false,
      }
    })

    afterEach(() => {
      delete (window as unknown as { posthog?: unknown }).posthog
    })

    it("sends agent_link_copied with agent_id after the link copy succeeds", async () => {
      await renderDetail()

      const copyLinkButton = getRequiredElement('[data-copy-action="link"]') as HTMLButtonElement
      await act(async () => {
        copyLinkButton.click()
        await Promise.resolve()
      })

      expect(capture).toHaveBeenCalledTimes(1)
      expect(capture).toHaveBeenCalledWith("agent_link_copied", { agent_id: "architect" })
    })

    it("sends agent_markdown_copied with agent_id after the original copy succeeds", async () => {
      await renderDetail()

      const copyOriginalButton = getRequiredElement('[data-copy-action="raw"]') as HTMLButtonElement
      await act(async () => {
        copyOriginalButton.click()
        await Promise.resolve()
      })

      expect(capture).toHaveBeenCalledTimes(1)
      expect(capture).toHaveBeenCalledWith("agent_markdown_copied", { agent_id: "architect" })
    })

    it("sends no event and keeps the failure state when the clipboard is rejected", async () => {
      Object.defineProperty(window.navigator, "clipboard", {
        configurable: true,
        value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      })
      Object.defineProperty(document, "execCommand", {
        configurable: true,
        value: vi.fn().mockReturnValue(false),
      })

      await renderDetail()

      const copyLinkButton = getRequiredElement('[data-copy-action="link"]') as HTMLButtonElement
      const copyOriginalButton = getRequiredElement('[data-copy-action="raw"]') as HTMLButtonElement
      await act(async () => {
        copyLinkButton.click()
        await Promise.resolve()
      })
      await act(async () => {
        copyOriginalButton.click()
        await Promise.resolve()
      })

      expect(copyLinkButton.textContent).toBe("Copy failed")
      expect(copyOriginalButton.textContent).toBe("Copy failed")
      expect(capture).not.toHaveBeenCalled()
    })

    it("never puts copied text or a URL in any payload", async () => {
      await renderDetail()

      await act(async () => {
        getRequiredElement('[data-copy-action="link"]').dispatchEvent(new MouseEvent("click", { bubbles: true }))
        await Promise.resolve()
      })
      await act(async () => {
        getRequiredElement('[data-copy-action="raw"]').dispatchEvent(new MouseEvent("click", { bubbles: true }))
        await Promise.resolve()
      })

      expect(capture).toHaveBeenCalledTimes(2)
      for (const [, properties] of capture.mock.calls) {
        const serialized = JSON.stringify(properties)
        expect(serialized).not.toMatch(/https?:|\/agents\/|# Architect/)
        expect(Object.keys(properties)).toEqual(["agent_id"])
      }
    })
  })
})

async function renderDetail(props: Partial<ComponentProps<typeof AgentDetailPageShell>> = {}) {
  await act(async () => {
    root.render(<AgentDetailPageShell payload={props.payload ?? payload} initialLanguage={props.initialLanguage ?? "en"} initialLocale={props.initialLocale ?? "en"} />)
    await Promise.resolve()
  })
}

function getRequiredElement(selector: string) {
  const element = container.querySelector(selector)

  if (!element) {
    throw new Error(`Element not found: ${selector}`)
  }

  return element
}

async function waitForElement(selector: string) {
  await waitUntil(() => container.querySelector(selector) !== null, selector)
}

async function waitForAbsence(selector: string) {
  await waitUntil(() => container.querySelector(selector) === null, `absence of ${selector}`)
}

async function waitUntil(predicate: () => boolean, label: string) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (predicate()) {
      return
    }
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }
  throw new Error(`Timed out waiting for ${label}`)
}
