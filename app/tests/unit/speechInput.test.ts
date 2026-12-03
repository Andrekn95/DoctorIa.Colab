import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isSpeechInputSupported,
  normalizeSpeechError,
  readSpeechResults,
  speechErrorMessage,
  startSpeechSession,
} from "../../src/client/voice/speechInput";

const result = (transcript: string, isFinal: boolean) =>
  Object.assign([{ transcript }], { isFinal });

class FakeRecognition {
  static last: FakeRecognition | null = null;
  static failOnStart = false;
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 0;
  onstart: any = null;
  onresult: any = null;
  onerror: any = null;
  onend: any = null;
  start = vi.fn(() => {
    if (FakeRecognition.failOnStart) throw new Error("busy");
  });
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
}

describe("readSpeechResults", () => {
  it("separa texto confirmado, provisional y lo último recibido", () => {
    const t = readSpeechResults({
      resultIndex: 1,
      results: [result("dolor de cabeza", true), result("hace tres", false)],
    });
    expect(t).toEqual({
      final: "dolor de cabeza",
      interim: "hace tres",
      latest: "hace tres",
      latestIsFinal: false,
    });
  });

  it("tolera eventos vacíos", () => {
    expect(readSpeechResults({})).toEqual({
      final: "",
      interim: "",
      latest: "",
      latestIsFinal: false,
    });
  });
});

describe("errores de voz", () => {
  it("normaliza los códigos del navegador", () => {
    expect(normalizeSpeechError("service-not-allowed")).toBe("not-allowed");
    expect(normalizeSpeechError("network")).toBe("network");
    expect(normalizeSpeechError("audio-capture")).toBe("unknown");
  });

  it("recomienda Chrome o Edge cuando el navegador no sirve", () => {
    expect(speechErrorMessage("unsupported")).toMatch(/Chrome o Edge/);
    expect(speechErrorMessage("network")).toMatch(/Chrome o Edge/);
  });
});

describe("startSpeechSession", () => {
  beforeEach(() => {
    FakeRecognition.last = null;
    FakeRecognition.failOnStart = false;
    vi.stubGlobal("window", { webkitSpeechRecognition: FakeRecognition });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sin API avisa 'unsupported' y no devuelve sesión", () => {
    vi.stubGlobal("window", {});
    const onError = vi.fn();
    expect(isSpeechInputSupported()).toBe(false);
    expect(startSpeechSession({ onResult: vi.fn(), onError })).toBeNull();
    expect(onError).toHaveBeenCalledWith("unsupported");
  });

  it("configura el reconocimiento y entrega la transcripción", () => {
    const onResult = vi.fn();
    startSpeechSession({ continuous: true, interimResults: true, onResult });
    const rec = FakeRecognition.last!;
    expect(rec.lang).toBe("es-ES");
    expect(rec.continuous).toBe(true);
    expect(rec.interimResults).toBe(true);
    expect(rec.start).toHaveBeenCalled();

    rec.onresult({ resultIndex: 0, results: [result("hola", true)] });
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({ final: "hola", latestIsFinal: true }),
    );
  });

  it("tras stop() la pantalla no recibe más eventos", () => {
    const onResult = vi.fn();
    const onEnd = vi.fn();
    const session = startSpeechSession({ onResult, onEnd })!;
    const rec = FakeRecognition.last!;
    session.stop();
    expect(rec.stop).toHaveBeenCalled();
    expect(rec.onend).toBeNull();
    expect(rec.onresult).toBeNull();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("avisa onEnd una sola vez cuando el navegador termina", () => {
    const onEnd = vi.fn();
    startSpeechSession({ onResult: vi.fn(), onEnd });
    const rec = FakeRecognition.last!;
    const handler = rec.onend;
    handler();
    handler();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("si el micrófono no arranca avisa 'start-failed'", () => {
    FakeRecognition.failOnStart = true;
    const onError = vi.fn();
    expect(startSpeechSession({ onResult: vi.fn(), onError })).toBeNull();
    expect(onError).toHaveBeenCalledWith("start-failed");
  });
});
