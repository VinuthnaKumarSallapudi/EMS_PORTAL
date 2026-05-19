import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, buildWebSocketUrl, type ApiMessage, getStoredTokens } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

function sortMessages(items: ApiMessage[]) {
  return [...items].sort((left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime());
}

function upsertMessage(items: ApiMessage[], incoming: ApiMessage) {
  const exists = items.some((item) => item.id === incoming.id);
  return exists ? items : sortMessages([...items, incoming]);
}

export function useChatChannel({ receiverId, projectId }: { receiverId?: string; projectId?: string }) {
  const { user, isReady } = useAuth();
  const queryClient = useQueryClient();
  const channelKey = useMemo(() => ["messages", projectId ? `project:${projectId}` : `user:${receiverId}`], [projectId, receiverId]);

  const query = useQuery({
    queryKey: channelKey,
    enabled: isReady && Boolean(user) && Boolean(receiverId || projectId),
    queryFn: async () => {
      const response = await api.listMessages({ otherUserId: receiverId, projectId });
      return sortMessages(response.items);
    },
  });

  useEffect(() => {
    const tokens = getStoredTokens();
    if (!user || !isReady || !tokens?.access_token || (!receiverId && !projectId)) return;

    const socket = new WebSocket(buildWebSocketUrl(tokens.access_token));
    socket.onmessage = (event) => {
      try {
        const incoming = JSON.parse(event.data) as ApiMessage;
        const isDirectMatch =
          receiverId &&
          ((incoming.sender_id === receiverId && incoming.receiver_id === user.id) ||
            (incoming.sender_id === user.id && incoming.receiver_id === receiverId));
        const isProjectMatch = projectId && incoming.project_id === projectId;

        if (!isDirectMatch && !isProjectMatch) return;

        queryClient.setQueryData<ApiMessage[]>(channelKey, (current = []) => upsertMessage(current, incoming));
      } catch {
        // Ignore malformed websocket payloads.
      }
    };

    return () => {
      socket.close();
    };
  }, [channelKey, isReady, projectId, queryClient, receiverId, user]);

  const sendMutation = useMutation({
    mutationFn: async (text: string) => api.sendMessage({ receiver_id: receiverId ?? null, project_id: projectId ?? null, message: text }),
    onSuccess: (message) => {
      queryClient.setQueryData<ApiMessage[]>(channelKey, (current = []) => upsertMessage(current, message));
    },
  });

  return {
    messages: query.data ?? [],
    isLoading: query.isLoading,
    isSending: sendMutation.isPending,
    sendMessage: (text: string) => sendMutation.mutateAsync(text),
  };
}
