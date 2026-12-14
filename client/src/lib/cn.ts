/*
 * @id     cmscore.lib_cn
 * @do     fusionner_classes_css
 * @role   utilitaire
 * @layer  ui
 * @human  Concatène des classes Tailwind, la dernière gagne sur les conflits.
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Concatène des classes en laissant la dernière gagner sur les conflits. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
