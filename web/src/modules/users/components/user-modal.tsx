import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import { fullName } from "@/lib/names";
import { saveUser } from "../actions";
import {
  createAccount,
  contact,
  roles,
  type Account,
  type Change,
} from "../schema";
export type Editor =
  { mode: "create"; row?: never } | { mode: "edit" | "status"; row: Account };
export function UserModal({
  editor,
  close,
}: {
  editor: Editor;
  close: (message?: string) => void;
}) {
  const { mode, row } = editor;
  const [error, setError] = useState("");
  const creating = mode === "create";
  const action = row?.activo ? "Desactivar" : "Activar";
  const formSchema = creating
    ? createAccount
    : createAccount.partial({ correo: true, rol: true });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      nombres: row?.nombres ?? "",
      apellidos: row?.apellidos ?? "",
      telefono: row?.telefono ?? "",
    },
  });
  const dismiss = () => {
    if (!isSubmitting) close();
  };
  const submit = handleSubmit(async (values) => {
    setError("");
    const data: Change =
      mode === "create"
        ? { mode, fields: createAccount.parse(values) }
        : mode === "edit"
          ? { mode, id: row.id, fields: contact.parse(values) }
          : { mode, id: row.id, activo: !row.activo };
    try {
      const result = await saveUser(data);
      if (typeof result === "string") return setError(result);
      close(
        creating
          ? result?.requested
            ? "Cuenta creada. Auth0 aceptó la solicitud del enlace para establecer la contraseña."
            : "Cuenta creada. No se pudo confirmar el envío. Si el correo no llega, pedí otro enlace desde «¿Olvidaste tu contraseña?» en el inicio de sesión."
          : mode === "edit"
            ? "Datos actualizados."
            : row.activo
              ? "Usuario desactivado."
              : "Usuario activado.",
      );
    } catch {
      setError(
        "No se pudo confirmar el cambio. Revisá el listado antes de repetirlo.",
      );
    }
  });
  return (
    <Modal
      title={
        creating
          ? "Nuevo usuario"
          : mode === "edit"
            ? "Editar usuario"
            : action + " usuario"
      }
      close={dismiss}
    >
      <form className="grid gap-4 text-sm" onSubmit={submit} noValidate>
        {mode === "status" ? (
          <p>
            ¿Querés {action.toLowerCase()} la cuenta de{" "}
            <strong>{fullName(row)}</strong>?{" "}
            {row.activo
              ? "Perderá el acceso al panel y se conservará su historial."
              : "Volverá a tener acceso al panel."}
          </p>
        ) : (
          <>
            {!creating && (
              <p className="text-muted wrap-anywhere">{row.correo}</p>
            )}
            {(["nombres", "apellidos", "telefono"] as const).map((key, i) => (
              <label key={key} className="grid gap-1">
                {["Nombres", "Apellidos", "Teléfono (opcional)"][i]}
                <input
                  type={key === "telefono" ? "tel" : "text"}
                  className="field"
                  maxLength={key === "telefono" ? 16 : 100}
                  {...register(key)}
                />
                {errors[key] && (
                  <span role="alert" className="text-red-700 dark:text-red-300">
                    {errors[key].message}
                  </span>
                )}
              </label>
            ))}
            {creating && (
              <>
                <label className="grid gap-1">
                  Correo electrónico
                  <input
                    className="field"
                    type="email"
                    maxLength={254}
                    {...register("correo")}
                  />
                  {errors.correo && (
                    <span
                      role="alert"
                      className="text-red-700 dark:text-red-300"
                    >
                      Ingresá un correo válido.
                    </span>
                  )}
                </label>
                <label className="grid gap-1">
                  Rol
                  <select className="field" {...register("rol")}>
                    <option value="">Seleccioná un rol</option>
                    {Object.entries(roles).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {errors.rol && (
                    <span
                      role="alert"
                      className="text-red-700 dark:text-red-300"
                    >
                      Seleccioná un rol.
                    </span>
                  )}
                </label>
                <p className="text-muted">
                  Al crear la cuenta, Auth0 enviará un enlace a este correo para
                  que el usuario establezca su contraseña.
                </p>
              </>
            )}
          </>
        )}
        {error && (
          <p className="text-red-700 dark:text-red-300" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            className="control"
            type="button"
            disabled={isSubmitting}
            onClick={dismiss}
          >
            Cancelar
          </button>
          <button
            className={
              mode === "status" && row.activo
                ? "control bg-red-700! text-white!"
                : "primary"
            }
            disabled={isSubmitting}
          >
            {isSubmitting
              ? "Guardando…"
              : creating
                ? "Crear usuario"
                : mode === "edit"
                  ? "Guardar cambios"
                  : action}
          </button>
        </div>
      </form>
    </Modal>
  );
}
