import { API_URL, getToken } from "./api";

type ToolArgs = Record<string, unknown>;

export type RealtimeHandlers = {
  onStatus?: (status: string) => void;
  onEvent?: (event: Record<string, unknown>) => void;
  onUserTranscript?: (text: string) => void;
  onAssistantTranscript?: (text: string) => void;
  onNeedsHuman?: () => void;
  onError?: (message: string) => void;
};

export type RealtimeSession = {
  stop: () => void;
  sendText: (text: string) => void;
};

async function authHeaders(): Promise<HeadersInit> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function startRealtimeVoice(params: {
  conversationId: string;
  handlers?: RealtimeHandlers;
}): Promise<RealtimeSession> {
  const { conversationId, handlers = {} } = params;
  handlers.onStatus?.("Solicitando micrófono…");

  const pc = new RTCPeerConnection();
  const remoteAudio = document.createElement("audio");
  remoteAudio.autoplay = true;
  remoteAudio.setAttribute("playsinline", "true");
  document.body.appendChild(remoteAudio);

  pc.ontrack = (e) => {
    remoteAudio.srcObject = e.streams[0];
  };

  const ms = await navigator.mediaDevices.getUserMedia({ audio: true });
  for (const track of ms.getTracks()) {
    pc.addTrack(track, ms);
  }

  const dc = pc.createDataChannel("oai-events");
  let assistantBuffer = "";

  async function runTool(name: string, args: ToolArgs, callId: string) {
    handlers.onStatus?.(`Ejecutando tool: ${name}`);
    const res = await fetch(`${API_URL}/voice/realtime/tool`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(await authHeaders()),
      },
      body: JSON.stringify({
        conversationId,
        name,
        arguments: args,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Error de tool");

    if (name === "request_human_takeover") handlers.onNeedsHuman?.();

    dc.send(
      JSON.stringify({
        type: "conversation.item.create",
        item: {
          type: "function_call_output",
          call_id: callId,
          output: JSON.stringify(data.result ?? data),
        },
      })
    );
    dc.send(JSON.stringify({ type: "response.create" }));
  }

  async function persistTranscript(role: "user" | "assistant", content: string) {
    try {
      await fetch(`${API_URL}/voice/realtime/transcript`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await authHeaders()),
        },
        body: JSON.stringify({ conversationId, role, content }),
      });
    } catch {
      /* best-effort */
    }
  }

  dc.addEventListener("open", () => {
    handlers.onStatus?.("Canal de eventos listo");
  });

  dc.addEventListener("message", (e) => {
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(String(e.data));
    } catch {
      return;
    }
    handlers.onEvent?.(event);
    const type = String(event.type || "");

    if (
      type === "conversation.item.input_audio_transcription.completed" ||
      type === "conversation.item.input_audio_transcription.done"
    ) {
      const text = String(
        (event as { transcript?: string }).transcript || ""
      ).trim();
      if (text) {
        handlers.onUserTranscript?.(text);
        void persistTranscript("user", text);
      }
    }

    if (
      type === "response.output_audio_transcript.delta" ||
      type === "response.audio_transcript.delta"
    ) {
      assistantBuffer += String((event as { delta?: string }).delta || "");
    }

    if (
      type === "response.output_audio_transcript.done" ||
      type === "response.audio_transcript.done"
    ) {
      const text =
        String((event as { transcript?: string }).transcript || "").trim() ||
        assistantBuffer.trim();
      assistantBuffer = "";
      if (text) {
        handlers.onAssistantTranscript?.(text);
        void persistTranscript("assistant", text);
      }
    }

    if (type === "response.done") {
      const response = event.response as
        | {
            output?: Array<{
              type?: string;
              name?: string;
              arguments?: string;
              call_id?: string;
            }>;
          }
        | undefined;
      const outputs = response?.output || [];
      for (const item of outputs) {
        if (item.type === "function_call" && item.name && item.call_id) {
          let args: ToolArgs = {};
          try {
            args = JSON.parse(item.arguments || "{}") as ToolArgs;
          } catch {
            args = {};
          }
          void runTool(item.name, args, item.call_id).catch((err) => {
            handlers.onError?.(
              err instanceof Error ? err.message : "Error ejecutando tool"
            );
          });
        }
      }
    }

    if (type === "error") {
      const err = event.error as { message?: string } | undefined;
      handlers.onError?.(err?.message || "Error Realtime");
    }
  });

  handlers.onStatus?.("Negociando WebRTC con OpenAI Realtime…");
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const sdpResponse = await fetch(
    `${API_URL}/voice/realtime/calls?conversationId=${encodeURIComponent(conversationId)}`,
    {
      method: "POST",
      body: offer.sdp || "",
      headers: {
        "Content-Type": "application/sdp",
        ...(await authHeaders()),
      },
    }
  );

  if (!sdpResponse.ok) {
    const err = await sdpResponse.json().catch(async () => ({
      error: await sdpResponse.text(),
    }));
    ms.getTracks().forEach((t) => t.stop());
    pc.close();
    remoteAudio.remove();
    throw new Error(err.error || "No se pudo iniciar la sesión Realtime");
  }

  const answerSdp = await sdpResponse.text();
  await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
  handlers.onStatus?.("En llamada (speech-to-speech)");

  return {
    stop: () => {
      ms.getTracks().forEach((t) => t.stop());
      pc.getSenders().forEach((s) => s.track?.stop());
      pc.close();
      remoteAudio.srcObject = null;
      remoteAudio.remove();
      handlers.onStatus?.("Llamada finalizada");
    },
    sendText: (text: string) => {
      if (dc.readyState !== "open") return;
      dc.send(
        JSON.stringify({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [{ type: "input_text", text }],
          },
        })
      );
      dc.send(JSON.stringify({ type: "response.create" }));
      handlers.onUserTranscript?.(text);
      void persistTranscript("user", text);
    },
  };
}
