export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  try {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !apiToken) {
      return res.status(500).json({
        error:
          "Environment variable CLOUDFLARE_ACCOUNT_ID atau CLOUDFLARE_API_TOKEN belum diatur di Vercel."
      });
    }

    const body = req.body || {};
    const prompt = body.prompt;
    const aspectRatio = body.aspect || body.aspectRatio || "9:16";

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({ error: "Prompt gambar wajib diisi." });
    }

    const sizeMap = {
      "9:16": { width: 576, height: 1024 },
      "16:9": { width: 1024, height: 576 },
      "1:1": { width: 768, height: 768 },
      "4:5": { width: 640, height: 800 }
    };
    const dims = sizeMap[aspectRatio] || sizeMap["9:16"];

    const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`;

    const cfResponse = await fetch(cfUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt: prompt.trim(),
        width: dims.width,
        height: dims.height,
        num_steps: 4
      })
    });

    if (!cfResponse.ok) {
      const errText = await cfResponse.text();
      return res.status(cfResponse.status).json({
        error: `Cloudflare Workers AI error (${cfResponse.status}): ${errText}`
      });
    }

    const contentType = cfResponse.headers.get("content-type") || "";

    if (contentType.includes("image/")) {
      const arrayBuf = await cfResponse.arrayBuffer();
      const base64 = Buffer.from(arrayBuf).toString("base64");
      return res.status(200).json({
        image: `data:${contentType};base64,${base64}`
      });
    }

    const data = await cfResponse.json();
    const b64 = data?.result?.image;
    if (!b64) {
      return res.status(502).json({
        error: "Respons Cloudflare Workers AI tidak memuat data gambar."
      });
    }

    const dataUrl = b64.startsWith("data:")
      ? b64
      : `data:image/png;base64,${b64}`;

    return res.status(200).json({ image: dataUrl });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || "Terjadi kesalahan internal pada server."
    });
  }
}
