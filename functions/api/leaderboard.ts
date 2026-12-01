export const onRequestGet: PagesFunction<{ DB: D1Database }> = async (context) => {
  try {
    const { results } = await context.env.DB.prepare(
      "SELECT name, score FROM runs ORDER BY score DESC, created_at ASC LIMIT 10"
    ).all();
    
    return new Response(JSON.stringify(results), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: "Failed to fetch leaderboard" }), { status: 500 });
  }
};

export const onRequestPost: PagesFunction<{ DB: D1Database }> = async (context) => {
  try {
    const { name, score } = await context.request.json() as { name: string, score: number };
    
    // Validation
    if (!name || typeof name !== "string" || name.length > 20) {
      return new Response(JSON.stringify({ error: "Invalid name" }), { status: 400 });
    }
    if (typeof score !== "number" || score < 0 || score > 1000000) {
      return new Response(JSON.stringify({ error: "Invalid score" }), { status: 400 });
    }

    // Rate Limiting (Simple IP Hash)
    const ip = context.request.headers.get("CF-Connecting-IP") || "unknown";
    const ipHashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
    const ipHash = Array.from(new Uint8Array(ipHashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');

    // Limit: 120 submissions per hour per IP
    const recentCount = await context.env.DB.prepare(
      "SELECT COUNT(*) as count FROM runs WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')"
    ).bind(ipHash).first<{ count: number }>();

    if (recentCount && recentCount.count >= 120) {
      return new Response(JSON.stringify({ error: "Rate limit exceeded" }), { status: 429 });
    }

    // Insert
    await context.env.DB.prepare(
      "INSERT INTO runs (name, score, ip_hash) VALUES (?, ?, ?)"
    ).bind(name, score, ipHash).run();

    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: "Failed to submit score" }), { status: 500 });
  }
};
