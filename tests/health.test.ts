import handler from "../netlify/functions/health";

async function health() {
  const response = await handler(new Request("http://localhost/api/health"));
  expect(response.status).toBe(200);
  return response.json();
}

test("reports runs enabled by default", async () => {
  delete process.env.DAYBREAK_DISABLE_RUNS;
  expect(await health()).toEqual({ ok: true, runsEnabled: true });
});

test("reports runs disabled when the kill switch is on", async () => {
  process.env.DAYBREAK_DISABLE_RUNS = "true";
  try {
    expect(await health()).toEqual({ ok: true, runsEnabled: false });
  } finally {
    delete process.env.DAYBREAK_DISABLE_RUNS;
  }
});
