export default async (request, context) => {
  const ua = request.headers.get("user-agent") || "";
  const isBot = /bot|spider|crawl|slurp|lighthouse|gsa-crawler|headless/i.test(ua);
  
  if (isBot) {
    return new Response("Access Denied", { status: 403 });
  }

  // Example Geo-blocking: Block specific countries if needed
  // Netlify provides geo data in context.geo
  const blockedCountries = ["CN", "RU", "KP"]; // Add countries you want to block
  const country = context.geo?.country?.code;

  if (country && blockedCountries.includes(country)) {
    return new Response("Access Denied for your region", { status: 403 });
  }

  return; // Continue to the next handler
};

export const config = {
  path: "/*",
};
