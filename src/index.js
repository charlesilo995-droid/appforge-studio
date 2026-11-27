export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/build-app") {
      if (request.method !== "POST") {
        return new Response(JSON.stringify({ error: "Method not allowed." }), {
          status: 405,
          headers: { "Content-Type": "application/json" }
        });
      }

      try {
        const apiKey = env.GEMINI_API_KEY;
        if (!apiKey) {
          return new Response(
            JSON.stringify({ error: "Missing GEMINI_API_KEY in Cloudflare settings." }),
            { status: 500, headers: { "Content-Type": "application/json" } }
          );
        }

        const { appType, vibePreset, promptRequest, brandColor, existingHtml } = await request.json();
        if (!promptRequest || !String(promptRequest).trim()) {
          return new Response(
            JSON.stringify({ error: "Please describe the app or website you want to build." }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }

        const systemText = `You are a senior frontend web app builder creating lively, realistic, customer-ready single-file HTML applications using Tailwind CSS via CDN (https://cdn.tailwindcss.com) and vanilla JavaScript.
Rules for htmlCode:
- Must be a complete HTML document starting with <!DOCTYPE html>.
- Make the UI feel alive and modern: smooth hover/tap transitions, clear badges/pills, realistic copy, interactive buttons/tabs/forms/calculators, and toast/status feedback when actions happen.
- Do NOT use external broken image links; use crisp inline SVG icons, emojis, or styled visual cards.
- Keep everything responsive and clean on mobile screens.
Return ONLY valid JSON matching the requested schema.`;

        const userPrompt = existingHtml
          ? `Update this existing web app based on the customer's revision request.
App Type: ${appType || "Web App"}
Style Preset: ${vibePreset || "Lively & Modern"}
Color / Visual Vibe: ${brandColor || "Emerald, dark slate, crisp cards"}
Revision Request: ${promptRequest}

Existing HTML:
${existingHtml}`
          : `Build a new web app from scratch.
App Type: ${appType || "Web App"}
Style Preset: ${vibePreset || "Lively & Modern"}
Color / Visual Vibe: ${brandColor || "Emerald, dark slate, crisp cards"}
Customer Request: ${promptRequest}`;

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: systemText }]
              },
              contents: [
                {
                  role: "user",
                  parts: [{ text: userPrompt }]
                }
              ],
              generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: "OBJECT",
                  properties: {
                    appName: { type: "STRING" },
                    summary: { type: "STRING" },
                    htmlCode: { type: "STRING" }
                  },
                  required: ["appName", "summary", "htmlCode"]
                },
                temperature: 0.75
              }
            })
          }
        );

        const geminiData = await geminiRes.json();
        if (!geminiRes.ok) {
          return new Response(
            JSON.stringify({ error: geminiData?.error?.message || "Gemini API error." }),
            { status: 502, headers: { "Content-Type": "application/json" } }
          );
        }

        const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        const parsed = JSON.parse(rawText);

        if (!parsed.htmlCode || typeof parsed.htmlCode !== "string") {
          return new Response(
            JSON.stringify({ error: "Model did not return valid HTML code." }),
            { status: 502, headers: { "Content-Type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({
            appName: parsed.appName || "Generated App",
            summary: parsed.summary || "Interactive single-file web app.",
            htmlCode: parsed.htmlCode
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message || "Server error." }), {
          status: 500,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not found", { status: 404 });
  }
};
