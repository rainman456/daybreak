export default async (_req: Request): Promise<Response> => {
  return Response.json({
    ok: true,
    runsEnabled: process.env.DAYBREAK_DISABLE_RUNS !== "true",
  });
};

export const config = {
  path: ["/api/health", "/healthz"],
  method: "GET",
};
