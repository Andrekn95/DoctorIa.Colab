import { describe, expect, it } from "vitest";
import { validateAIVoiceCommand } from "../../src/clinical/services/voiceAssistant";

const query = "Anota en la historia de María González que presenta fiebre de 38 grados";

describe("validateAIVoiceCommand (tarea VOICE)", () => {
  it("acepta una interpretación literal y devuelve el dictado tal cual lo dijo el médico", () => {
    expect(
      validateAIVoiceCommand(
        {
          intent: "CREATE_NOTE",
          patientQuery: "maria gonzalez",
          clinicalText: "PRESENTA FIEBRE DE 38 GRADOS",
        },
        query,
      ),
    ).toEqual({
      intent: "CREATE_NOTE",
      patientQuery: "maria gonzalez",
      clinicalText: "presenta fiebre de 38 grados",
    });
  });

  it("rechaza dictado que la IA reescribió o completó", () => {
    expect(
      validateAIVoiceCommand(
        {
          intent: "CREATE_NOTE",
          patientQuery: "María González",
          clinicalText: "Paciente febril (38 °C), probable infección viral",
        },
        query,
      ),
    ).toBeNull();
  });

  it("rechaza un paciente que no aparece en la orden", () => {
    expect(
      validateAIVoiceCommand(
        { intent: "RETRIEVE", patientQuery: "Pedro Ruiz" },
        "Dame el resumen de María González",
      ),
    ).toBeNull();
  });

  it("rechaza intenciones desconocidas o respuestas mal formadas", () => {
    expect(
      validateAIVoiceCommand({ intent: "UNKNOWN", patientQuery: "María" }, query),
    ).toBeNull();
    expect(validateAIVoiceCommand(null, query)).toBeNull();
    expect(validateAIVoiceCommand("CREATE_NOTE", query)).toBeNull();
  });

  it("no admite dictado clínico en una consulta de resumen", () => {
    expect(
      validateAIVoiceCommand(
        { intent: "RETRIEVE", patientQuery: "María González", clinicalText: "presenta fiebre" },
        query,
      ),
    ).toBeNull();
  });

  it("acepta RETRIEVE sin dictado", () => {
    expect(
      validateAIVoiceCommand(
        { intent: "RETRIEVE", patientQuery: "PAC-001", clinicalText: "" },
        "Resumen de PAC-001",
      ),
    ).toEqual({ intent: "RETRIEVE", patientQuery: "PAC-001" });
  });
});
