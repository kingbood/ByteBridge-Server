// node --test tools/check-tester-landing.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {isPublicTester, publishedTester} from "../app/tester-download.js";

test("the public beta entry admits only the installer page and its instructions", () => {
  for (const hash of ["#tester", "#tester-guide"]) assert.equal(isPublicTester(hash), true);
  for (const hash of ["", "#tester/", "#tester-draft/01", "#tester-sale/cpu", "#tester-profile/123",
                       "#tester-buy", "#tests", "#tester-guide?next=admin", "#profile", "#admin"])
    assert.equal(isPublicTester(hash), false, hash);
});

test("hosted Pages subdirectory and beta root both use their own generic installer", async () => {
  for (const base of ["https://example.invalid/ByteBridge/#tester", "https://beta.example.invalid/#tester"]) {
    const signal = new AbortController().signal;
    const calls = [];
    const result = await publishedTester(signal, async (path, options) => {
      assert.equal(options.signal, signal);
      assert.equal(options.redirect, "error");
      assert.equal(options.credentials, "omit");
      assert.equal(options.cache, "no-store");
      calls.push([options.method || "GET", new URL(path, base).href]);
      if (calls.length === 1) return Response.json({
        version:"7.45.12", origin:"https://other.invalid/", url:"/wrong.exe", ticket:"private"
      });
      return new Response(null, {headers:{"content-type":"application/octet-stream", "content-length":"123456"}});
    });
    const root = base.split("#")[0];
    assert.deepEqual(calls, [
      ["GET", root+"tester-release.json"],
      ["HEAD", root+"ByteBridge-Setup.exe?v=7.45.12"]
    ]);
    assert.deepEqual(result, {version:"7.45.12", href:"./ByteBridge-Setup.exe?v=7.45.12"});
  }
});

test("missing manifest, malformed versions and non-installers do not create a download", async () => {
  for (const manifest of [
    new Response(null,{status:404}),
    new Response("<!doctype html>"),
    ...[undefined,null,42,"","1.2","1.2.3/evil","1.2.3?token=x","https://other.invalid/file.exe"]
      .map(version => Response.json({version}))
  ]) {
    let calls=0;
    await assert.rejects(publishedTester(undefined, async () => { calls++; return manifest; }));
    assert.equal(calls,1);
  }
  for (const response of [
    new Response(null,{status:404}),new Response(null,{status:503}),
    new Response(null,{headers:{"content-type":"text/html"}}),
    new Response(null,{headers:{"content-type":"application/octet-stream","content-length":"0"}})
  ]) await assert.rejects(publishedTester(undefined, async (path, {method}) =>
    method === "HEAD" ? response : Response.json({version:"1.2.3"})));
});

test("a request can be cancelled when navigating away", async () => {
  const signal=AbortSignal.abort();
  await assert.rejects(publishedTester(signal, async (_, options) => options.signal.throwIfAborted()),
    {name:"AbortError"});
});
