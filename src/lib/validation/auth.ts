import { z } from "zod";

/**
 * Compartido entre el formulario (React Hook Form) y la Server Action: una
 * sola fuente de verdad para la validación, nunca duplicada en los dos lados.
 */

export const loginSchema = z.object({
  email: z.string().min(1, "Ingresa tu correo").email("Correo inválido"),
  password: z.string().min(1, "Ingresa tu contraseña"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registroSchema = z
  .object({
    nombre: z.string().min(2, "Ingresa tu nombre"),
    email: z.string().min(1, "Ingresa tu correo").email("Correo inválido"),
    // Mismo mínimo que el proyecto local (config.toml minimum_password_length)
    // para que el mensaje de error nunca contradiga lo que Supabase Auth acepta.
    password: z.string().min(6, "Mínimo 6 caracteres"),
    confirmarPassword: z.string().min(1, "Confirma tu contraseña"),
  })
  .refine((data) => data.password === data.confirmarPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmarPassword"],
  });

export type RegistroInput = z.infer<typeof registroSchema>;
