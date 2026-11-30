import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("wasp/server/email", () => ({
  emailSender: { send: vi.fn().mockResolvedValue({ id: "email-1" }) },
}));

vi.spyOn(console, "log").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});
vi.spyOn(console, "error").mockImplementation(() => {});

import { emailSender } from "wasp/server/email";
import {
  formatAppointmentDate,
  sendAppointmentReminders,
} from "../../src/server/appointmentReminders";

function cita(id: string, email: string | null) {
  return {
    id,
    scheduledAt: new Date(Date.now() + 36 * 60 * 60 * 1000),
    durationMinutes: 30,
    reminderStatus: null,
    medico: { fullName: "Dr. House", specialty: "Medicina Interna" },
    patient: { user: { email } },
    familiarDependiente: null,
  };
}

function makeContext(citas: any[], sendError = false) {
  const update = vi.fn().mockResolvedValue({});
  if (sendError) {
    vi.mocked(emailSender.send).mockRejectedValueOnce(new Error("provider down"));
  }
  return {
    entities: {
      Cita: {
        findMany: vi.fn().mockResolvedValue(citas),
        update,
      },
    },
  };
}

afterEach(() => {
  vi.clearAllMocks();
  vi.mocked(emailSender.send).mockResolvedValue({ id: "email-1" } as any);
});

describe("sendAppointmentReminders job", () => {
  it("solo consulta citas confirmadas en la ventana de 24–48 h sin recordatorio previo", async () => {
    const context = makeContext([]);
    const result = await sendAppointmentReminders({}, context as any);

    expect(result).toEqual({ scanned: 0, sent: 0, failed: 0, skipped: 0 });
    const where = context.entities.Cita.findMany.mock.calls[0][0].where;
    expect(where.status).toBe("SCHEDULED");
    expect(where.secretaryId).toEqual({ not: null });
    expect(where.reminderSentAt).toBe(null);
    expect(where.scheduledAt.gte).toBeInstanceOf(Date);
    expect(where.scheduledAt.lt).toBeInstanceOf(Date);
  });

  it("envía el recordatorio y marca la cita como SENT sin contenido clínico", async () => {
    const context = makeContext([cita("cita-1", "paciente@clinic.test")]);
    const result = await sendAppointmentReminders({}, context as any);

    expect(result.sent).toBe(1);
    expect(emailSender.send).toHaveBeenCalledTimes(1);
    const payload = vi.mocked(emailSender.send).mock.calls[0][0];
    expect(payload.subject).toContain("Recordatorio de cita");
    expect(payload.text).not.toContain("Motivo");
    expect(context.entities.Cita.update).toHaveBeenCalledWith({
      where: { id: "cita-1" },
      data: expect.objectContaining({ reminderStatus: "SENT" }),
    });
  });

  it("marca SKIPPED cuando el paciente no tiene email", async () => {
    const context = makeContext([cita("cita-2", null)]);
    const result = await sendAppointmentReminders({}, context as any);
    expect(result.skipped).toBe(1);
    expect(emailSender.send).not.toHaveBeenCalled();
    expect(context.entities.Cita.update).toHaveBeenCalledWith({
      where: { id: "cita-2" },
      data: expect.objectContaining({ reminderStatus: "SKIPPED" }),
    });
  });

  it("formatea la hora en la zona horaria de Ecuador, no en la del servidor", () => {
    // 14:00 UTC = 09:00 en Quito (UTC-5)
    const formatted = formatAppointmentDate(new Date("2026-12-02T14:00:00Z"));
    expect(formatted).toContain("09:00");
    expect(formatted).not.toContain("14:00");
  });

  it("marca FAILED y permite reintento si Resend rechaza el envío", async () => {
    const context = makeContext([cita("cita-3", "paciente@clinic.test")], true);
    const result = await sendAppointmentReminders({}, context as any);
    expect(result.failed).toBe(1);
    expect(context.entities.Cita.update).toHaveBeenCalledWith({
      where: { id: "cita-3" },
      data: { reminderStatus: "FAILED" },
    });
  });
});
