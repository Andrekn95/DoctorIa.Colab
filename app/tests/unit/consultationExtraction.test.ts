import { describe, expect, it } from "vitest";
import {
  consultationResponseSchema,
  keepLiteralMedications,
  toConsultationExtraction,
} from "../../src/clinical/services/consultationExtraction";

const transcript =
  "Buenos días. Vengo porque tengo dolor de garganta y fiebre desde hace tres días. " +
  "Le voy a dar amoxicilina de 500 miligramos cada 8 horas por 7 días y paracetamol si hay fiebre.";

describe("keepLiteralMedications", () => {
  it("acepta medicamentos que se dijeron, sin importar tildes ni mayúsculas", () => {
    const meds = keepLiteralMedications(
      [
        { medicationName: "Amoxicilina", dose: "500 mg", frequency: "cada 8 horas", duration: "7 días" },
        { medicationName: "PARACETAMOL", instructions: "si hay fiebre" },
      ],
      transcript,
    );
    expect(meds.map((m) => m.medicationName)).toEqual(["Amoxicilina", "PARACETAMOL"]);
    expect(meds[0]).toMatchObject({ dose: "500 mg", route: null });
  });

  it("descarta medicamentos que la IA inventó", () => {
    const meds = keepLiteralMedications(
      [{ medicationName: "ibuprofeno" }, { medicationName: "amoxicilina" }],
      transcript,
    );
    expect(meds.map((m) => m.medicationName)).toEqual(["amoxicilina"]);
  });

  it("no acepta coincidencias parciales dentro de otra palabra", () => {
    expect(keepLiteralMedications([{ medicationName: "amoxi" }], transcript)).toEqual([]);
  });

  it("descarta duplicados, nombres vacíos y elementos mal formados", () => {
    const meds = keepLiteralMedications(
      [{ medicationName: "amoxicilina" }, { medicationName: "Amoxicilina" }, { medicationName: "" }, "x", null],
      transcript,
    );
    expect(meds).toHaveLength(1);
  });
});

describe("toConsultationExtraction", () => {
  const parse = (raw: unknown) => consultationResponseSchema.parse(raw);

  it("normaliza vacíos a null y filtra medicamentos", () => {
    const result = toConsultationExtraction(
      parse({
        sections: {
          motivoConsulta: "Dolor de garganta y fiebre",
          notaClinica: "",
          examenFisico: "null",
          valoracionClinica: "N/A",
          planIndicaciones: "Amoxicilina 500 mg cada 8 horas por 7 días",
        },
        medications: [{ medicationName: "amoxicilina" }, { medicationName: "azitromicina" }],
      }),
      transcript,
    );
    expect(result.sections).toEqual({
      motivoConsulta: "Dolor de garganta y fiebre",
      notaClinica: null,
      examenFisico: null,
      valoracionClinica: null,
      planIndicaciones: "Amoxicilina 500 mg cada 8 horas por 7 días",
    });
    expect(result.medications.map((m) => m.medicationName)).toEqual(["amoxicilina"]);
    expect(result.unclassifiedContent).toBeNull();
  });

  it("si la IA no clasifica nada, conserva la transcripción íntegra (RNF-004)", () => {
    const result = toConsultationExtraction(
      parse({
        sections: {
          motivoConsulta: "",
          notaClinica: "",
          examenFisico: "",
          valoracionClinica: "",
          planIndicaciones: "",
        },
      }),
      transcript,
    );
    expect(result.sections.notaClinica).toBe(transcript);
    expect(result.medications).toEqual([]);
  });

  it("trata 'No mencionado en la consulta' como sección vacía y mantiene el fallback (RNF-004)", () => {
    const filler = "No mencionado en la consulta.";
    const result = toConsultationExtraction(
      parse({
        sections: {
          motivoConsulta: filler,
          notaClinica: filler,
          examenFisico: "no mencionado",
          valoracionClinica: filler,
          planIndicaciones: filler,
        },
      }),
      transcript,
    );
    expect(result.sections.motivoConsulta).toBeNull();
    expect(result.sections.notaClinica).toBe(transcript);
  });

  it("normaliza alertas_fidelidad: ausente → [], ignora valores que no son texto", () => {
    const sections = {
      motivoConsulta: "Fiebre",
      notaClinica: "",
      examenFisico: "",
      valoracionClinica: "",
      planIndicaciones: "",
    };
    expect(toConsultationExtraction(parse({ sections }), transcript).alertasFidelidad).toEqual([]);
    const result = toConsultationExtraction(
      parse({ sections, alertas_fidelidad: ["  Fiebre sin cifra  ", 3, { a: 1 }, ""] }),
      transcript,
    );
    expect(result.alertasFidelidad).toEqual(["Fiebre sin cifra"]);
    expect(
      toConsultationExtraction(parse({ sections, alertas_fidelidad: "texto suelto" }), transcript)
        .alertasFidelidad,
    ).toEqual([]);
  });

  it("rechaza respuestas sin el objeto sections", () => {
    expect(consultationResponseSchema.safeParse({ medications: [] }).success).toBe(false);
  });
});
