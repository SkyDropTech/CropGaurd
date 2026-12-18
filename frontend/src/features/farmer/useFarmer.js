import { useContext } from 'react'
import { FarmerContext } from './farmer-context.js'

export function useFarmer() {
  const context = useContext(FarmerContext)
  if (!context) {
    throw new Error('useFarmer must be used inside FarmerProvider.')
  }
  return context
}
