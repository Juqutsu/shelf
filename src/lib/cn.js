import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Join class names and let later Tailwind utilities win over earlier ones.
 * Lets components ship sensible defaults that a `className` prop can override
 * without specificity games.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}
