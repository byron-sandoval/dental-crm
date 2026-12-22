"use client";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Logo } from "./logo";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  Clock3,
  Globe,
  Phone,
  Save,
  LockKeyhole,
} from "lucide-react";
import { fields, type Values } from "../schema";
import { updateClinic } from "../actions";
import type { Clinic } from "../types";

function defaults(c: Clinic): Values {
  return {
    nombre: c.nombre,
    descripcion: c.descripcion ?? "",
    logo_url: c.logo_url ?? "",
    telefono: c.telefono,
    whatsapp: c.whatsapp,
    correo: c.correo ?? "",
    direccion: c.direccion,
    google_maps_url: c.google_maps_url ?? "",
    zona_horaria: c.zona_horaria,
    moneda: c.moneda,
    metodos_pago: c.metodos_pago.join("\n"),
    anticipacion_minima_minutos: c.anticipacion_minima_minutos,
    dias_maximos_reserva: c.dias_maximos_reserva,
    minutos_entre_citas: c.minutos_entre_citas,
  };
}
const groups = [
  {
    title: "Información general",
    icon: Building2,
    items: [
      ["nombre", "Nombre de la clínica"],
      ["descripcion", "Descripción", "textarea"],
    ],
  },
  {
    title: "Contacto y ubicación",
    icon: Phone,
    items: [
      ["telefono", "Teléfono", "tel"],
      ["whatsapp", "WhatsApp", "tel"],
      ["correo", "Correo electrónico", "email"],
      ["google_maps_url", "Enlace de Google Maps", "url", "https://…"],
      ["direccion", "Dirección", "textarea"],
    ],
  },
  {
    title: "Preferencias de citas",
    icon: Clock3,
    items: [
      ["anticipacion_minima_minutos", "Anticipación mínima (min)", "number"],
      ["dias_maximos_reserva", "Días máximos para reservar", "number"],
      ["minutos_entre_citas", "Margen entre citas (min)", "number"],
    ],
  },
  {
    title: "Región y pagos",
    icon: Globe,
    items: [
      ["zona_horaria", "Zona horaria", "text", "America/Managua"],
      ["moneda", "Moneda", "text", "NIO"],
      ["metodos_pago", "Métodos de pago, uno por línea", "textarea"],
    ],
  },
] as const;

export function ClinicForm({
  clinic,
  editable,
}: {
  clinic: Clinic;
  editable: boolean;
}) {
  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { isDirty, dirtyFields, isSubmitting, errors },
  } = useForm<Values>({
    resolver: zodResolver(fields),
    defaultValues: defaults(clinic),
  });
  const [notice, setNotice] = useState("");
  const [file, setFile] = useState<File>();
  const logoUrl = useWatch({ control, name: "logo_url" });
  const dirty = isDirty || !!file;
  const [error, setError] = useState("");
  function clear() {
    setNotice("");
    setError("");
  }
  const submit = handleSubmit(async (values) => {
    if (!editable || !dirty) return;
    clear();
    const changes = Object.fromEntries(
      Object.entries(values).filter(([k]) => dirtyFields[k as keyof Values]),
    );
    try {
      const upload = file ? new FormData() : undefined;
      if (file) upload?.set("logo", file);
      const result = await updateClinic(changes, upload);
      if (!result.clinic) {
        setError(result.error);
        return;
      }
      reset(defaults(result.clinic));
      setFile(undefined);
      setNotice("Cambios guardados.");
    } catch {
      setError(
        "No pudimos comprobar el resultado. Recargá antes de reintentar.",
      );
    }
  });
  return (
    <form
      className="mx-auto max-w-6xl space-y-6"
      onSubmit={submit}
      onChangeCapture={clear}
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Configuración de la clínica
          </h1>
          <p className="mt-1 text-muted">
            Datos de la clínica y reglas para reservar citas.
          </p>
        </div>
        {!editable && (
          <span className="control">
            <LockKeyhole size={15} />
            Solo lectura
          </span>
        )}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1.2fr_1fr]">
        {[groups.slice(0, 2), groups.slice(2)].map((column) => (
          <div key={column[0].title} className="grid min-w-0 gap-5">
            {column.map(({ title, icon: Icon, items }) => (
              <fieldset
                key={title}
                aria-label={title}
                disabled={!editable || isSubmitting}
                className="card min-w-0 p-5 sm:p-6"
              >
                <h2 className="mb-5 flex items-center gap-3 text-base font-semibold">
                  <span className="rounded-xl bg-tint p-2 text-brand">
                    <Icon size={18} />
                  </span>
                  {title}
                </h2>
                {title === "Información general" && (
                  <div className="mb-5 space-y-3 border-b border-line pb-5">
                    <div className="flex items-center gap-4">
                      <div className="grid size-20 shrink-0 place-items-center rounded-xl border border-line bg-tint text-brand">
                        <Logo file={file} url={logoUrl} />
                      </div>
                      <div className="min-w-0">
                        <p className="title truncate">
                          {file?.name || "Logotipo de la clínica"}
                        </p>
                        <p className="subtitle">PNG, JPG o WebP · Hasta 2 MB</p>
                        {editable && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            <label className="control relative cursor-pointer focus-within:ring-2 focus-within:ring-brand">
                              Elegir imagen
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="absolute inset-0 w-full cursor-pointer opacity-0"
                                onChange={(e) => {
                                  const selected = e.target.files?.[0];
                                  e.target.value = "";
                                  if (!selected) return;
                                  if (
                                    !selected.size ||
                                    selected.size > 2097152 ||
                                    ![
                                      "image/png",
                                      "image/jpeg",
                                      "image/webp",
                                    ].includes(selected.type)
                                  ) {
                                    setError(
                                      "Elegí un PNG, JPG o WebP de hasta 2 MB.",
                                    );
                                    return;
                                  }
                                  setValue("logo_url", "", {
                                    shouldDirty: true,
                                    shouldValidate: true,
                                  });
                                  setFile(selected);
                                }}
                              />
                            </label>
                            {(file || logoUrl) && (
                              <button
                                type="button"
                                className="control text-red-600"
                                onClick={() => {
                                  clear();
                                  setFile(undefined);
                                  setValue("logo_url", "", {
                                    shouldDirty: true,
                                    shouldValidate: true,
                                  });
                                }}
                              >
                                Quitar
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <input type="hidden" {...register("logo_url")} />
                    {file && (
                      <p className="subtitle">
                        La imagen será pública al guardar los cambios.
                      </p>
                    )}
                  </div>
                )}
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  {items.map((item) => {
                    const [key, label, kind, placeholder] = item as readonly [
                      keyof Values,
                      string,
                      string?,
                      string?,
                    ];
                    const number = kind === "number";
                    const issue = errors[key];
                    const props = {
                      className:
                        "field font-normal disabled:bg-canvas aria-invalid:border-red-500",
                      placeholder,
                      "aria-invalid": !!issue,
                      ...register(key, { valueAsNumber: number }),
                    };
                    return (
                      <label
                        key={key}
                        className={
                          "grid min-w-0 gap-1.5 text-[13px] font-medium " +
                          (kind === "textarea" || key === "minutos_entre_citas"
                            ? "sm:col-span-2"
                            : "")
                        }
                      >
                        {label}
                        {kind === "textarea" ? (
                          <textarea rows={3} {...props} />
                        ) : (
                          <input
                            {...props}
                            type={kind ?? "text"}
                            list={key === "zona_horaria" ? "zones" : undefined}
                            min={
                              number
                                ? Number(key === "dias_maximos_reserva")
                                : undefined
                            }
                          />
                        )}
                        {issue && (
                          <span role="alert" className="text-xs text-red-600">
                            {number
                              ? "Usá un número entero desde " +
                                (key === "dias_maximos_reserva" ? 1 : 0) +
                                "."
                              : issue.message}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        ))}
      </div>
      <datalist id="zones">
        {Intl.supportedValuesOf("timeZone").map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
      {editable && (
        <footer className="card sticky bottom-3 flex flex-wrap items-center justify-end gap-3 p-4 shadow-md">
          <p
            role="status"
            className={
              "mr-auto text-sm " + (error ? "text-red-600" : "text-muted")
            }
          >
            {error || notice || (dirty ? "Cambios sin guardar" : "")}
          </p>
          <button
            type="button"
            className="control"
            disabled={!dirty || isSubmitting}
            onClick={() => {
              reset();
              setFile(undefined);
              clear();
            }}
          >
            Cancelar
          </button>
          <button className="primary" disabled={!dirty || isSubmitting}>
            <Save size={16} />
            {isSubmitting ? "Guardando…" : "Guardar cambios"}
          </button>
        </footer>
      )}
    </form>
  );
}
