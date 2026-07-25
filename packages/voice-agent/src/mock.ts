export function mockAgentReply(userText: string, disclosureDone: boolean): {
  reply: string;
  disclosureJustSaid: boolean;
  suggestTool?: string;
} {
  const lower = userText.toLowerCase();

  if (!disclosureDone) {
    return {
      reply:
        "Le atiende un asistente de inteligencia artificial de TeleVoice. Esta conversación puede quedar registrada. ¿En qué puedo ayudarle? Puedo consultar disponibilidad, crear citas o reservas, o tomar sus datos.",
      disclosureJustSaid: true,
    };
  }

  if (
    lower.includes("persona") ||
    lower.includes("humano") ||
    lower.includes("operador")
  ) {
    return {
      reply:
        "Por supuesto. Voy a solicitar que un agente humano le atienda. Queda registrado el takeover.",
      disclosureJustSaid: false,
      suggestTool: "request_human_takeover",
    };
  }

  if (
    lower.includes("cita") ||
    lower.includes("reserva") ||
    lower.includes("disponib") ||
    lower.includes("hora")
  ) {
    return {
      reply:
        "Puedo ayudarle con la agenda. Indíqueme la fecha deseada (por ejemplo, mañana o 2026-07-28) y el servicio. En modo demo consultaré disponibilidad con el CRM.",
      disclosureJustSaid: false,
      suggestTool: "check_availability",
    };
  }

  if (
    lower.includes("precio") ||
    lower.includes("horario") ||
    lower.includes("dónde") ||
    lower.includes("donde") ||
    lower.includes("faq")
  ) {
    return {
      reply:
        "Consultaré la información del negocio. ¿Qué necesita saber exactamente?",
      disclosureJustSaid: false,
      suggestTool: "answer_faq",
    };
  }

  return {
    reply:
      "Entendido. ¿Desea pedir una cita/reserva, consultar información o dejar sus datos para que le llamemos?",
    disclosureJustSaid: false,
  };
}
