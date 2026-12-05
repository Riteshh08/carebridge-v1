import { create } from 'zustand';

interface FamilyUiState {
  selectedFamilyMemberId: string | null;
  hasCompletedOnboarding: boolean;
  setSelectedFamilyMemberId: (id: string | null) => void;
  markOnboardingComplete: () => void;
}

export const useFamilyUiStore = create<FamilyUiState>((set) => ({
  selectedFamilyMemberId: null,
  hasCompletedOnboarding: false,
  setSelectedFamilyMemberId: (id) => set({ selectedFamilyMemberId: id }),
  markOnboardingComplete: () => set({ hasCompletedOnboarding: true }),
}));
