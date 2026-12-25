import { useState } from "react";
import { useList } from "@/hooks/use-list";
import * as Dialog from "@radix-ui/react-dialog";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  booking,
  type Suggestion,
  type Booking,
} from "@/modules/appointments/schemas";
import { createVisit } from "../actions";

export function NewVisit({
  data,
  done,
  chat,
}: {
  data: {
    date: string;
    today: string;
    dentist?: string;
    doctors: { id: string; name: string; available: boolean }[];
  };
  chat?: {
    id: string;
    patientId: string;
    suggestion: Suggestion | null | false;
    name: string;
  };
  done: () => void;
}) {
  const request = chat?.suggestion || null;
  const preset =
    request?.odontologo_id &&
    data.doctors.some((d) => d.available && d.id === request.odontologo_id)
      ? request
      : null;
  const [term, setTerm] = useState("");
  const patients = useList(chat ? "" : "Pacientes", term);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { isSubmitting, errors },
  } = useForm<Booking>({
    resolver: zodResolver(booking),
    defaultValues: {
      fecha: preset?.fecha ?? (data.date < data.today ? data.today : data.date),
      hora: preset?.hora ?? "",
      servicio_id: preset?.servicio_id ?? "",
      odontologo_id: preset?.odontologo_id ?? data.dentist,
      paciente_id: chat?.patientId,
      origen: chat ? "WHATSAPP" : "TELEFONO",
    },
  });
  const doctor = useWatch({ control, name: "odontologo_id" });
  const service = useWatch({ control, name: "servicio_id" });
  const options = useList(doctor ? "asignaciones" : "", doctor);
  const [error, setError] = useState("");
  const submit = handleSubmit(async (values) => {
    const failure = await createVisit(values, chat?.id).catch(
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
      {chat ? (
        <div className="rounded-xl bg-canvas p-3 text-sm">
          <strong>{chat.name}</strong>
          {request && (
            <p className="mt-2">
              Solicitud · {request.servicio} ·{" "}
              {request.fecha.split("-").reverse().join("/")} · {request.hora}
            </p>
          )}
          {request && !preset && (
            <p role="status" className="mt-2 font-medium">
              El horario solicitado ya no está disponible para esta selección.
              Acordá otro horario con el paciente.
            </p>
          )}
          {chat.suggestion === false && (
            <p role="alert">
              No se pudo consultar la solicitud. Revisá el chat y completá los
              datos manualmente.
            </p>
          )}
          <p className="subtitle">
            WhatsApp · La cita quedará pendiente de confirmación.
          </p>
        </div>
      ) : (
        <>
          {" "}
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
        </>
      )}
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
          value={service ?? ""}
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
      {!chat && (
        <label>
          Origen
          <select className="field" {...register("origen")}>
            <option value="TELEFONO">Teléfono</option>
            <option value="PRESENCIAL">Presencial</option>
            <option value="WHATSAPP">WhatsApp</option>
          </select>
        </label>
      )}
      {(error || Object.keys(errors).length > 0) && (
        <p role="alert" className="text-red-600">
          {error || "Revisá los campos de la cita."}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Dialog.Close className="control" type="button">
          Cancelar
        </Dialog.Close>
        <button
          disabled={isSubmitting || !options?.some((s) => s.id === service)}
          className="primary"
        >
          {isSubmitting ? "Guardando…" : "Guardar cita"}
        </button>
      </div>
    </form>
  );
}
