# Cumplimiento RGPD + AI Act (MVP)

## AI Act (UE 2024/1689)

- **Transparencia**: aviso de IA configurable por tenant (`aiDisclosureEnabled` / `aiDisclosureText`), mostrado al inicio de conversaciones.
- **Supervisión humana**: takeover desde el dashboard y tool `request_human_takeover`.
- **Trazabilidad**: conversaciones con transcript JSON + `auditLog`.
- **Documentación técnica**: este repositorio y `plan.txt`.

## RGPD

- Minimización: el agente pide solo datos necesarios para la gestión.
- Multi-tenant: aislamiento lógico por `tenantId`.
- Residencia UE: desplegar BD y app en servidor UE (Plesk); revisar subencargados (OpenAI Realtime procesa audio).
- Derechos: canal de soporte del implantador; logs de acceso en audit.

## Kit implantación (cliente final)

1. Informar a usuarios finales del uso de IA en llamadas.
2. Firmar DPA con el proveedor TeleVoice / implantador.
3. Canal de reclamaciones y ejercicio de derechos.
4. Retención de grabaciones/transcripts acotada y documentada.
