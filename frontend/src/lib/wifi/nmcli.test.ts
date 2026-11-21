import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bandFromFrequency,
  buildConnectArgs,
  parseNetworks,
  parseSavedWifi,
  splitTerse,
  validateConnectRequest,
} from "./nmcli.ts";

describe("splitTerse", () => {
  it("splits on colons", () => {
    assert.deepEqual(splitTerse("*:Home:WPA2:80:2412 MHz"), ["*", "Home", "WPA2", "80", "2412 MHz"]);
  });

  it("keeps escaped colons and backslashes inside a field", () => {
    assert.deepEqual(splitTerse("Cafe\\:Guest:a\\\\b:"), ["Cafe:Guest", "a\\b", ""]);
  });
});

describe("bandFromFrequency", () => {
  it("maps frequencies to bands", () => {
    assert.equal(bandFromFrequency("2437 MHz"), "2.4 GHz");
    assert.equal(bandFromFrequency("5580 MHz"), "5 GHz");
    assert.equal(bandFromFrequency("6115 MHz"), "6 GHz");
    assert.equal(bandFromFrequency("junk"), "unknown");
  });
});

describe("parseSavedWifi", () => {
  it("keeps only Wi-Fi connection names", () => {
    const out = "@:802-11-wireless\ntailscale0:tun\nCafe\\:Guest:802-11-wireless\nlo:loopback\n";
    assert.deepEqual([...parseSavedWifi(out)].sort(), ["@", "Cafe:Guest"]);
  });
});

describe("parseNetworks", () => {
  const output = [
    "*:@:WPA2:92:2412 MHz",
    " :Office:WPA2 WPA3:60:5580 MHz",
    " :Office:WPA2 WPA3:75:2462 MHz",
    " :::40:2412 MHz",
    " :Free Wifi::55:2437 MHz",
    "",
  ].join("\n");

  it("drops hidden networks, dedupes by SSID keeping the strongest, current first", () => {
    const nets = parseNetworks(output, new Set(["Office"]));
    assert.deepEqual(
      nets.map((n) => [n.ssid, n.signal, n.band, n.inUse, n.saved, n.secured]),
      [
        ["@", 92, "2.4 GHz", true, false, true],
        ["Office", 75, "2.4 GHz", false, true, true],
        ["Free Wifi", 55, "2.4 GHz", false, false, false],
      ],
    );
  });

  it("lists every band an SSID is seen on", () => {
    const office = parseNetworks(output, new Set()).find((n) => n.ssid === "Office");
    assert.deepEqual(office?.bands, ["2.4 GHz", "5 GHz"]);
  });
});

describe("validateConnectRequest", () => {
  it("accepts an SSID with a WPA password", () => {
    assert.deepEqual(validateConnectRequest({ ssid: "Office", password: "secret123" }), {
      ok: true,
      value: { ssid: "Office", password: "secret123" },
    });
  });

  it("accepts an SSID without a password (open or saved network)", () => {
    assert.deepEqual(validateConnectRequest({ ssid: "Office" }), { ok: true, value: { ssid: "Office" } });
  });

  it("rejects bad input", () => {
    for (const body of [
      null,
      "Office",
      { ssid: "" },
      { ssid: "x".repeat(33) },
      { ssid: "bad\nname" },
      { ssid: "Office", password: "short" },
      { ssid: "Office", password: "y".repeat(64) },
      { ssid: "Office", password: 12345678 },
    ]) {
      assert.equal(validateConnectRequest(body).ok, false, JSON.stringify(body));
    }
  });
});

describe("buildConnectArgs", () => {
  it("brings up a saved network when no password is given", () => {
    assert.deepEqual(buildConnectArgs({ ssid: "Office" }, new Set(["Office"])), [
      "--wait", "30", "connection", "up", "id", "Office",
    ]);
  });

  it("connects with a password, as separate argv entries", () => {
    assert.deepEqual(buildConnectArgs({ ssid: "My; Net", password: "p@ss word" }, new Set()), [
      "--wait", "30", "device", "wifi", "connect", "My; Net", "password", "p@ss word",
    ]);
  });

  it("connects to an unsaved open network without a password", () => {
    assert.deepEqual(buildConnectArgs({ ssid: "Free Wifi" }, new Set()), [
      "--wait", "30", "device", "wifi", "connect", "Free Wifi",
    ]);
  });
});
