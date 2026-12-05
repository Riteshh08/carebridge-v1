import { create } from 'zustand';

interface AssociateUiState {
  activeVisitStep: number;
  setActiveVisitStep: (step: number) => void;
}

export const useAssociateUiStore = create<AssociateUiState>((set) => ({
  activeVisitStep: 0,
  setActiveVisitStep: (step) => set({ activeVisitStep: step }),
}));
