import assert from "node:assert/strict";
import test from "node:test";
import { fetchBangumiData } from "../scripts/anime/providers/bangumi.mjs";

function jsonResponse(body, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

test("a failed Bangumi collection request rejects instead of returning partial data", async (t) => {
	const originalFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = originalFetch;
	});
	let calls = 0;
	globalThis.fetch = async () => {
		calls++;
		return calls === 1
			? // The first (watching) category page returns data; the next
				// collection-type request fails with a server error.
				jsonResponse({ data: [{ subject_id: 1, rate: 8 }], total: 1 })
			: jsonResponse({ error: { message: "boom" } }, 500);
	};

	await assert.rejects(
		() => fetchBangumiData({ userId: "test-user" }),
		/HTTP 500/,
	);
	assert.ok(calls >= 2, "the failure happens after a first successful page");
});

test("a 404 collection type still counts as an empty category", async (t) => {
	const originalFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = originalFetch;
	});
	globalThis.fetch = async () => jsonResponse({}, 404);

	const result = await fetchBangumiData({ userId: "test-user" });
	assert.deepEqual(result.rawItems, []);
});

test("a 404 after the first collection page rejects instead of discarding it", async (t) => {
	const originalFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = originalFetch;
	});
	globalThis.fetch = async (url) =>
		new URL(url).searchParams.get("offset") === "0"
			? jsonResponse({
					data: Array.from({ length: 10 }, (_, subject_id) => ({ subject_id })),
					total: 11,
				})
			: jsonResponse({}, 404);
	await assert.rejects(
		() =>
			fetchBangumiData({
				userId: "test-user",
				request: { pageSize: 10, minDelayMs: 1 },
			}),
		/HTTP 404/,
	);
});

test("a transient failure retries the same page once without duplicate entries", async (t) => {
	const originalFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = originalFetch;
	});
	const offsets = [];
	globalThis.fetch = async (url, init) => {
		const parsed = new URL(url);
		if (parsed.pathname.includes("/subjects/")) {
			return jsonResponse({ name_cn: "test" });
		}
		if (parsed.searchParams.get("type") !== "3") {
			return jsonResponse({ data: [], total: 0 });
		}
		const offset = parsed.searchParams.get("offset");
		offsets.push({ offset, signal: init.signal });
		if (offset === "0") {
			return jsonResponse({
				data: Array.from({ length: 10 }, (_, i) => ({
					subject_id: i + 1,
					subject: { name_cn: "test" },
				})),
				total: 11,
			});
		}
		if (offsets.length === 2) throw new DOMException("timed out", "AbortError");
		return jsonResponse({
			data: [{ subject_id: 11, subject: { name_cn: "test" } }],
			total: 11,
		});
	};
	const result = await fetchBangumiData({
		userId: "test-user",
		request: { pageSize: 10, minDelayMs: 1 },
	});
	assert.deepEqual(
		offsets.map(({ offset }) => offset),
		["0", "10", "10"],
	);
	assert.notEqual(offsets[1].signal, offsets[2].signal);
	assert.equal(result.rawItems.length, 11);
	assert.equal(
		new Set(result.rawItems.map((item) => item.identity.subjectId)).size,
		11,
	);
});

test("repeated timeout fails after one retry without returning a partial snapshot", async (t) => {
	const originalFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = originalFetch;
	});
	let calls = 0;
	globalThis.fetch = async () => {
		calls++;
		throw new DOMException("timed out", "AbortError");
	};
	await assert.rejects(
		() => fetchBangumiData({ userId: "test-user" }),
		/timed out/,
	);
	assert.equal(calls, 2);
});

test("a non-transient collection error is not retried", async (t) => {
	const originalFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = originalFetch;
	});
	let calls = 0;
	globalThis.fetch = async () => {
		calls++;
		return jsonResponse({}, 403);
	};
	await assert.rejects(
		() => fetchBangumiData({ userId: "test-user" }),
		/HTTP 403/,
	);
	assert.equal(calls, 1);
});

test("a Retry-After beyond the retry budget fails without an early retry", async (t) => {
	const originalFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = originalFetch;
	});
	let calls = 0;
	globalThis.fetch = async () => {
		calls++;
		return new Response("busy", {
			status: 429,
			headers: { "Retry-After": "60" },
		});
	};
	await assert.rejects(
		() => fetchBangumiData({ userId: "test-user" }),
		/HTTP 429/,
	);
	assert.equal(calls, 1);
});
