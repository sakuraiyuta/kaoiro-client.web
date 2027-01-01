// Draws one diagram from a text that is not trusted. The page gives it nothing else but the
// colours; see docs/specs/diagrams.md.
import mermaid from "mermaid";

onmessage = async ({ data }: MessageEvent<{ text: string; dark: boolean }>) => {
  try {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: data.dark ? "dark" : "default",
    });
    const { svg, width, height } = await mermaid.render("diagram", data.text);
    postMessage({ svg, width, height });
  } catch {
    postMessage(null);
  }
};
