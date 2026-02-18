/**
 * Utility functions for the Orchard client
 */

type ClassValue = string | undefined | null | false | Record<string, boolean>

/**
 * Merge class names conditionally
 * Supports strings, falsy values, and objects with boolean values
 */
export function cn(...classes: ClassValue[]): string {
  const result: string[] = []
  
  for (const cls of classes) {
    if (!cls) continue
    
    if (typeof cls === 'string') {
      result.push(cls)
    } else if (typeof cls === 'object') {
      for (const [key, value] of Object.entries(cls)) {
        if (value) result.push(key)
      }
    }
  }
  
  return result.join(' ')
}

