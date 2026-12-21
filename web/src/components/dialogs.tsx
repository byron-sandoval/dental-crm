import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { booking, type Booking } from "@/lib/booking";
import { assignments, createVisit, directory, history } from "@/app/actions";
import type { DashboardData } from "@/lib/dashboard";

export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="card fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[min(92%,490px)] -translate-1/2 overflow-y-auto p-6 shadow-xl"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold">
              {title}
            </Dialog.Title>
            <Dialog.Close className="icon" aria-label="Cerrar">
              <X size={17} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type Entry = { id?: string; name: string; detail?: string };
function useList(section: string, term = "", chatId?: string) {
  const [result, setResult] = useState<{ key: string; items?: Entry[] }>();
  const key = JSON.stringify([section, term, chatId]);
  useEffect(() => {
    if (!section) return;
    let active = true;
    const timer = setTimeout(
      () => {
        const load = chatId
          ? history(chatId)
          : section === "asignaciones"
            ? assignments(term)
            : directory(section, term);
        load
          .then((items) => {
            if (active) setResult({ key, items });
          })
          .catch(() => {
            if (active) setResult({ key });
          });
      },
      term ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [section, term, chatId, key]);
  return result?.key === key ? (result.items ?? null) : undefined;
}
export function List({ items }: { items?: Entry[] | null }) {
  if (!items?.length)
    return (
      <p className="empty">
        {items === undefined
          ? "Cargando…"
          : items === null
            ? "No se pudo realizar la consulta."
            : "Sin resultados."}
      </p>
    );
  return (
    <ul className="divide-y divide-line">
      {items.map((r, i) => (
        <li key={r.id ?? i} className="py-3 wrap-break-word">
          <strong className="font-medium">{r.name}</strong>
          <p className="subtitle whitespace-pre-wrap">{r.detail}</p>
        </li>
      ))}
    </ul>
  );
}
export function Directory({
  section,
  chatId,
}: {
  section: string;
  chatId?: string;
}) {
  const [term, setTerm] = useState("");
  const items = useList(section, term, chatId);
  return (
    <>
      {["Pacientes", "Servicios", "Usuarios"].includes(section) && (
        <input
          type="search"
          className="field"
          maxLength={100}
          placeholder="Buscar por nombre…"
          aria-label="Buscar"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      )}
      <List items={items} />
    </>
  );
}

export function NewVisit({
  data,
  done,
}: {
  data: DashboardData;
  done: () => void;
}) {
  const [term, setTerm] = useState("");
  const patients = useList("Pacientes", term);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { isSubmitting, errors },
  } = useForm<Booking>({
    resolver: zodResolver(booking),
    defaultValues: {
      fecha: data.date < data.today ? data.today : data.date,
      odontologo_id: data.dentist,
      origen: "TELEFONO",
    },
  });
  const doctor = useWatch({ control, name: "odontologo_id" });
  const options = useList(doctor ? "asignaciones" : "", doctor);
  const [error, setError] = useState("");
  const submit = handleSubmit(async (values) => {
    const failure = await createVisit(values).catch(
      () => "No se pudo confirmar el resultado. Revisá la agenda.",
    );
    if (failure) setError(failure);
    else done();
  });
  return (
    <form
      onSubmit={submit}
      className="grid gap-4 [&_label]:grid [&_label]:gap-1.5"
    >
      <label>
        Buscar paciente
        <input
          type="search"
          className="field"
          maxLength={100}
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setValue("paciente_id", "");
          }}
          placeholder="Nombre o teléfono"
        />
      </label>
      <label>
        Paciente
        <select className="field" {...register("paciente_id")} required>
          <option value="">
            {patients === undefined
              ? "Buscando…"
              : patients?.length
                ? "Seleccioná un paciente"
                : "Sin resultados"}
          </option>
          {patients?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.detail}
            </option>
          ))}
        </select>
      </label>
      <label>
        Odontólogo
        <select
          className="field"
          {...register("odontologo_id", {
            onChange: () => setValue("servicio_id", ""),
          })}
          required
        >
          <option value="">Seleccioná un odontólogo</option>
          {data.doctors
            .filter((d) => d.available)
            .map((d) => (
              <option value={d.id} key={d.id}>
                {d.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Servicio
        <select
          className="field"
          disabled={!doctor}
          {...register("servicio_id")}
          required
        >
          <option value="">
            {doctor && options?.length === 0
              ? "Sin servicios asignados"
              : "Seleccioná un servicio"}
          </option>
          {options?.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Fecha
          <input
            className="field min-w-0"
            type="date"
            min={data.today}
            {...register("fecha")}
            required
          />
        </label>
        <label>
          Hora
          <input
            className="field min-w-0"
            type="time"
            {...register("hora")}
            required
          />
        </label>
      </div>
      <label>
        Origen
        <select className="field" {...register("origen")}>
          <option value="TELEFONO">Teléfono</option>
          <option value="PRESENCIAL">Presencial</option>
          <option value="WHATSAPP">WhatsApp</option>
        </select>
      </label>
      {(error || Object.keys(errors).length > 0) && (
        <p role="alert" className="text-red-600">
          {error || "Revisá los campos de la cita."}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Dialog.Close className="control" type="button">
          Cancelar
        </Dialog.Close>
        <button disabled={isSubmitting} className="primary">
          {isSubmitting ? "Guardando…" : "Guardar cita"}
        </button>
      </div>
    </form>
  );
}
