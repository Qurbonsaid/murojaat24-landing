import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "./client";

export type Termo24Device = {
  _id: string;
  name: string | null;
  address?: {
    full: string | null;
    street: string | null;
    house: string | null;
    coordinates?: {
      lat: number | null;
      lng: number | null;
    };
  };
  quarter: string | null;
  sector: string | null;
  input: number;
  output: number;
  status: "ok" | "input_fault" | "output_fault" | "both_fault";
  timestamp: string;
};

export type Termo24Subscription = {
  deviceId: string;
  inputMin: number | null;
  inputMax: number | null;
  outputMin: number | null;
  outputMax: number | null;
};

export const useTermo24Devices = () => {
  return useQuery({
    queryKey: ["termo24", "devices"],
    queryFn: async () => {
      const response = await apiRequest<Termo24Device[]>("/api/termo24/all");
      return response.data;
    },
    staleTime: 30_000,
  });
};

export const useTermo24Subscriptions = (telegramId: string | null) => {
  return useQuery({
    queryKey: ["termo24", "subscriptions", telegramId],
    queryFn: async () => {
      const response = await apiRequest<Termo24Subscription[]>(
        `/api/termo24/subscriptions?telegramId=${encodeURIComponent(telegramId!)}`
      );
      return response.data;
    },
    enabled: Boolean(telegramId),
  });
};

export const useSaveTermo24Subscriptions = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      telegramId: string;
      subscriptions: Termo24Subscription[];
    }) => {
      const response = await apiRequest<string>("/api/termo24/subscriptions", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      return response.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["termo24", "subscriptions", variables.telegramId],
      });
    },
  });
};
