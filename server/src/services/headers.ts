const headerNames = [
  "Strict-Transport-Security",
  "Content-Security-Policy",
  "X-Frame-Options",
  "X-Content-Type-Options",
  "Referrer-Policy",
  "Permissions-Policy",
];

export interface HeadersResult {
  url: string;
  status: number;
  score: number;
  headers: { name: string; value: string | null; passed: boolean }[];
}

export function checkHeaders(response: Response, url: URL): HeadersResult {
  const headers = headerNames.map((name) => {
    const value = response.headers.get(name)?.trim() || null;
    const passed = value !== null && (name !== "Strict-Transport-Security" || url.protocol === "https:");
    return { name, value, passed };
  });

  return {
    url: url.href,
    status: response.status,
    score: Math.round(headers.filter((header) => header.passed).length / headers.length * 100),
    headers,
  };
}
