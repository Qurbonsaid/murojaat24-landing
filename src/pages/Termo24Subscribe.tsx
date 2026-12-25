import { useEffect, useMemo, useState } from "react";
import { isTMA, miniApp, retrieveLaunchParams } from "@tma.js/sdk-react";
import { Bell, Loader2, Search, Thermometer } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  useSaveTermo24Subscriptions,
  useTermo24Devices,
  useTermo24Subscriptions,
  type Termo24Subscription,
} from "@/lib/api/termo24";

type DraftMap = Record<
  string,
  {
    selected: boolean;
    inputMin: string;
    inputMax: string;
    outputMin: string;
    outputMax: string;
  }
>;

const statusLabel: Record<string, { text: string; variant: "default" | "destructive" | "secondary" }> = {
  ok: { text: "Ishlamoqda", variant: "default" },
  input_fault: { text: "Kiruvchi xato", variant: "destructive" },
  output_fault: { text: "Chiquvchi xato", variant: "destructive" },
  both_fault: { text: "Nosoz", variant: "destructive" },
};

const parseOptionalNumber = (value: string): number | null => {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
};

const Termo24Subscribe = () => {
  const [telegramId, setTelegramId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<DraftMap>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      if (isTMA()) {
        const params = retrieveLaunchParams();
        const userId = params.tgWebAppData?.user?.id;
        if (userId) {
          setTelegramId(String(userId));
        }
      }
    } catch {
      // Opened outside Telegram Mini App
    }
  }, []);

  const devicesQuery = useTermo24Devices();
  const subsQuery = useTermo24Subscriptions(telegramId);
  const saveMutation = useSaveTermo24Subscriptions();

  useEffect(() => {
    if (hydrated || !subsQuery.data) return;
    const next: DraftMap = {};
    for (const sub of subsQuery.data) {
      next[sub.deviceId] = {
        selected: true,
        inputMin: sub.inputMin !== null ? String(sub.inputMin) : "",
        inputMax: sub.inputMax !== null ? String(sub.inputMax) : "",
        outputMin: sub.outputMin !== null ? String(sub.outputMin) : "",
        outputMax: sub.outputMax !== null ? String(sub.outputMax) : "",
      };
    }
    setDrafts(next);
    setHydrated(true);
  }, [subsQuery.data, hydrated]);

  const filteredDevices = useMemo(() => {
    const devices = devicesQuery.data || [];
    const q = search.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter((d) =>
      [d._id, d.name, d.quarter, d.sector, d.address?.full]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }, [devicesQuery.data, search]);

  const selectedCount = useMemo(
    () => Object.values(drafts).filter((d) => d.selected).length,
    [drafts]
  );

  const toggleDevice = (deviceId: string, checked: boolean) => {
    setDrafts((prev) => ({
      ...prev,
      [deviceId]: {
        selected: checked,
        inputMin: prev[deviceId]?.inputMin ?? "",
        inputMax: prev[deviceId]?.inputMax ?? "",
        outputMin: prev[deviceId]?.outputMin ?? "",
        outputMax: prev[deviceId]?.outputMax ?? "",
      },
    }));
  };

  const updateField = (
    deviceId: string,
    field: "inputMin" | "inputMax" | "outputMin" | "outputMax",
    value: string
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [deviceId]: {
        selected: prev[deviceId]?.selected ?? true,
        inputMin: prev[deviceId]?.inputMin ?? "",
        inputMax: prev[deviceId]?.inputMax ?? "",
        outputMin: prev[deviceId]?.outputMin ?? "",
        outputMax: prev[deviceId]?.outputMax ?? "",
        [field]: value,
      },
    }));
  };

  const handleSave = async () => {
    if (!telegramId) {
      toast.error("Iltimos, bu sahifani Telegram bot orqali oching.");
      return;
    }

    const subscriptions: Termo24Subscription[] = Object.entries(drafts)
      .filter(([, d]) => d.selected)
      .map(([deviceId, d]) => ({
        deviceId,
        inputMin: parseOptionalNumber(d.inputMin),
        inputMax: parseOptionalNumber(d.inputMax),
        outputMin: parseOptionalNumber(d.outputMin),
        outputMax: parseOptionalNumber(d.outputMax),
      }));

    try {
      await saveMutation.mutateAsync({ telegramId, subscriptions });
      toast.success("Bildirishnoma sozlamalari saqlandi");
      if (isTMA() && miniApp.close.isAvailable()) {
        setTimeout(() => miniApp.close(), 600);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Saqlashda xatolik yuz berdi"
      );
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur px-4 py-3">
        <div className="flex items-center gap-2 mb-3">
          <Thermometer className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-semibold">Termo24 bildirishnomalar</h1>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Qurilma, mahalla yoki sektor qidirish..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="p-4 space-y-3 max-w-2xl mx-auto">
        {!telegramId && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Bu sahifa Telegram Mini App sifatida ishlaydi. Bildirishnomalarga
            obuna bo‘lish uchun botda <code>/termo24</code> buyrug‘ini yuboring.
          </div>
        )}

        {devicesQuery.isLoading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Qurilmalar yuklanmoqda...</span>
          </div>
        ) : devicesQuery.isError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            Qurilmalarni yuklashda xatolik yuz berdi.
          </div>
        ) : filteredDevices.length === 0 ? (
          <div className="text-center py-12 text-sm text-muted-foreground">
            Qurilma topilmadi.
          </div>
        ) : (
          filteredDevices.map((device) => {
            const draft = drafts[device._id];
            const isSelected = Boolean(draft?.selected);
            const badge = statusLabel[device.status] || {
              text: device.status,
              variant: "secondary" as const,
            };

            return (
              <div
                key={device._id}
                className={`rounded-xl border p-4 transition-colors ${
                  isSelected ? "border-primary bg-primary/5" : "bg-card"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    id={`device-${device._id}`}
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => toggleDevice(device._id, e.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 rounded border border-input accent-primary cursor-pointer"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`device-${device._id}`}
                        className="font-medium text-sm cursor-pointer truncate"
                      >
                        {device.name || device._id}
                      </label>
                      <Badge variant={badge.variant} className="shrink-0 text-xs">
                        {badge.text}
                      </Badge>
                    </div>
                    {(device.address?.full || device.quarter || device.sector) && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {[device.quarter, device.sector, device.address?.full]
                          .filter(Boolean)
                          .join(" • ")}
                      </p>
                    )}
                    <div className="flex gap-4 mt-2 text-xs">
                      <span>
                        Kiruvchi: <strong>{device.input}°C</strong>
                      </span>
                      <span>
                        Chiquvchi: <strong>{device.output}°C</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {isSelected && (
                  <div className="grid grid-cols-2 gap-2.5 mt-3 pt-3 border-t">
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">
                        Kiruvchi Min (°C)
                      </label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        placeholder="Masalan: 40"
                        value={draft?.inputMin ?? ""}
                        onChange={(e) =>
                          updateField(device._id, "inputMin", e.target.value)
                        }
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">
                        Kiruvchi Max (°C)
                      </label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        placeholder="Masalan: 90"
                        value={draft?.inputMax ?? ""}
                        onChange={(e) =>
                          updateField(device._id, "inputMax", e.target.value)
                        }
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">
                        Chiquvchi Min (°C)
                      </label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        placeholder="Masalan: 30"
                        value={draft?.outputMin ?? ""}
                        onChange={(e) =>
                          updateField(device._id, "outputMin", e.target.value)
                        }
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">
                        Chiquvchi Max (°C)
                      </label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        placeholder="Masalan: 80"
                        value={draft?.outputMax ?? ""}
                        onChange={(e) =>
                          updateField(device._id, "outputMax", e.target.value)
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="fixed bottom-0 inset-x-0 border-t bg-background/95 backdrop-blur p-4">
        <div className="max-w-2xl mx-auto">
          <Button
            className="w-full"
            onClick={handleSave}
            disabled={!telegramId || saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Bell className="h-4 w-4 mr-2" />
            )}
            Saqlash ({selectedCount} ta qurilma)
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Termo24Subscribe;
