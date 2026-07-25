import { defaultTenantConfig } from "@televoice/config";
import type { Sector, TenantConfig } from "@televoice/shared";
import type { Tenant } from "@prisma/client";

export function parseTenantConfig(tenant: Tenant): TenantConfig {
  const base = defaultTenantConfig((tenant.sector as Sector) || "general");
  try {
    const parsed = JSON.parse(tenant.configJson || "{}") as Partial<TenantConfig>;
    return {
      ...base,
      ...parsed,
      sector: (tenant.sector as Sector) || base.sector,
      businessHours: parsed.businessHours ?? base.businessHours,
      customFields: parsed.customFields ?? base.customFields,
    };
  } catch {
    return base;
  }
}
