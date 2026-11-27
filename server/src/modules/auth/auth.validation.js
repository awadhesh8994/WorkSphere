import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
export const passwordRule = z.string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use 128 characters or fewer")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export const registerSchema = z.object({ name: z.string().trim().min(2, "Enter your full name").max(80), email, password: passwordRule });
export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(128) });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password: passwordRule });
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  emailNotifications: z.boolean().optional(),
});
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordRule });
