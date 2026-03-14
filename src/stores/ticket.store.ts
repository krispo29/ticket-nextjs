import { create } from "zustand";
import type { Ticket, TicketComment, TicketAttachment } from "@/lib/db/schema";

interface TicketFilters {
  status?: Ticket["status"][];
  priority?: Ticket["priority"][];
  category?: Ticket["category"][];
  search?: string;
  projectId?: string;
}

interface TicketState {
  // Tickets
  tickets: Ticket[];
  currentTicket: Ticket | null;
  filters: TicketFilters;
  isLoading: boolean;
  error: string | null;

  // Actions
  setTickets: (tickets: Ticket[]) => void;
  setCurrentTicket: (ticket: Ticket | null) => void;
  addTicket: (ticket: Ticket) => void;
  updateTicket: (id: string, updates: Partial<Ticket>) => void;
  setFilters: (filters: TicketFilters) => void;
  resetFilters: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
}

export const useTicketStore = create<TicketState>((set) => ({
  // Initial state
  tickets: [],
  currentTicket: null,
  filters: {},
  isLoading: false,
  error: null,

  // Actions
  setTickets: (tickets) => set({ tickets }),
  setCurrentTicket: (ticket) => set({ currentTicket: ticket }),
  addTicket: (ticket) =>
    set((state) => ({ tickets: [ticket, ...state.tickets] })),
  updateTicket: (id, updates) =>
    set((state) => ({
      tickets: state.tickets.map((t) => (t.id === id ? { ...t, ...updates } : t)),
      currentTicket:
        state.currentTicket?.id === id
          ? { ...state.currentTicket, ...updates }
          : state.currentTicket,
    })),
  setFilters: (filters) => set({ filters }),
  resetFilters: () => set({ filters: {} }),
  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),
}));
