import { describe, expect, it } from "vite-plus/test"

import { agentCatalogSnapshot } from "@/data/trait-catalog"
import { buildEntryPayload } from "@/lib/catalog-loader"
import { buildAgentDetailMetadata, buildCatalogMetadata, buildHomeMetadata } from "@/lib/metadata-builder"

describe("metadata-builder", () => {
  it("builds homepage metadata with canonical, OG, twitter and JSON-LD", () => {
    const metadata = buildHomeMetadata(agentCatalogSnapshot.items.length)

    expect(metadata.canonical).toBe("https://trait.hagicode.com/")
    expect(metadata.openGraph.url).toBe(metadata.canonical)
    expect(metadata.twitter.card).toBe("summary_large_image")
    expect(metadata.jsonLd[0]["@type"]).toBe("WebSite")
    expect(metadata.jsonLd[0].isPartOf.url).toBe("https://hagicode.com/")
    expect(metadata.jsonLd[1]["@type"]).toBe("Organization")
  })

  it("builds catalog metadata for the canonical directory route", () => {
    const metadata = buildCatalogMetadata(agentCatalogSnapshot.items.length)

    expect(metadata.canonical).toBe("https://trait.hagicode.com/agents/")
    expect(metadata.title).toContain("Catalog")
    expect(metadata.jsonLd[0]["@type"]).toBe("CollectionPage")
    expect(metadata.jsonLd[0].publisher["@id"]).toBe("https://hagicode.com/#organization")
  })

  it("builds detail metadata with language alternates and structured data", () => {
    const item = agentCatalogSnapshot.items.find((entry) => entry.agentId === "architect")

    expect(item).toBeDefined()
    if (!item) {
      return
    }

    const metadata = buildAgentDetailMetadata(buildEntryPayload(item, agentCatalogSnapshot).item, "zh-CN")

    expect(metadata.canonical).toBe("https://trait.hagicode.com/agents/architect/zh-CN/")
    expect(metadata.alternates.some((alternate) => alternate.hreflang === "en")).toBe(true)
    expect(metadata.alternates.some((alternate) => alternate.hreflang === "zh-CN")).toBe(true)
    expect(metadata.jsonLd[0]["@type"]).toBe("CreativeWork")
    expect(metadata.jsonLd[0].publisher["@id"]).toBe("https://hagicode.com/#organization")
  })
})
