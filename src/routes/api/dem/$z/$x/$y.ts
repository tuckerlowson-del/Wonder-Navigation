import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/dem/$z/$x/$y")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const z = Number(params.z);
        const x = Number(params.x);
        const y = Number(String(params.y).replace(/\.png$/, ""));
        if (![z, x, y].every((n) => Number.isInteger(n) && n >= 0) || z > 15 || x > 2 ** z || y > 2 ** z) {
          return new Response("Bad tile", { status: 400 });
        }
        try {
          const upstream = await fetch(
            `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
            { signal: AbortSignal.timeout(10000) },
          );
          if (!upstream.ok) return new Response(null, { status: 404 });
          return new Response(await upstream.arrayBuffer(), {
            headers: {
              "Content-Type": "image/png",
              "Cache-Control": "public, max-age=86400",
            },
          });
        } catch {
          return new Response(null, { status: 502 });
        }
      },
    },
  },
});
