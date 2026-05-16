import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNotifications } from '../components/Notifications';
import toast from 'react-hot-toast';

interface WebSocketMessage {
  type: 'notification' | 'data_update' | 'presence' | 'system' | 'chat';
  payload: any;
  timestamp: number;
  id: string;
  userId?: string;
  roomId?: string;
}

interface WebSocketConfig {
  url: string;
  reconnectAttempts?: number;
  reconnectInterval?: number;
  heartbeatInterval?: number;
  enableReconnect?: boolean;
  protocols?: string[];
}

interface PresenceData {
  userId: string;
  status: 'online' | 'away' | 'busy' | 'offline';
  lastSeen: number;
  metadata?: Record<string, any>;
}

interface UseWebSocketReturn {
  isConnected: boolean;
  connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'reconnecting' | 'error';
  sendMessage: (message: Omit<WebSocketMessage, 'timestamp' | 'id'>) => void;
  joinRoom: (roomId: string) => void;
  leaveRoom: (roomId: string) => void;
  updatePresence: (status: PresenceData['status'], metadata?: Record<string, any>) => void;
  onlineUsers: PresenceData[];
  error: string | null;
  reconnect: () => void;
  disconnect: () => void;
}

export const useWebSocket = (config: WebSocketConfig): UseWebSocketReturn => {
  const { user } = useAuth();
  const { addNotification } = useNotifications();
  
  const {
    url,
    reconnectAttempts = 5,
    reconnectInterval = 3000,
    heartbeatInterval = 30000,
    enableReconnect = true,
    protocols = []
  } = config;

  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'reconnecting' | 'error'>('disconnected');
  const [onlineUsers, setOnlineUsers] = useState<PresenceData[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const messageQueueRef = useRef<Omit<WebSocketMessage, 'timestamp' | 'id'>[]>([]);
  const currentRoomsRef = useRef<Set<string>>(new Set());

  const generateMessageId = useCallback(() => {
    return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }, []);

  const createWebSocket = useCallback(() => {
    try {
      setConnectionStatus('connecting');
      setError(null);

      const wsUrl = `${url}?token=${user?.token || ''}&userId=${user?.id || ''}`;
      const ws = new WebSocket(wsUrl, protocols);
      
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        setIsConnected(true);
        setConnectionStatus('connected');
        reconnectAttemptsRef.current = 0;
        
        // Start heartbeat
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
        }
        heartbeatIntervalRef.current = setInterval(() => {
          sendMessage({ type: 'system', payload: { action: 'heartbeat' } });
        }, heartbeatInterval);

        // Re-join rooms if any
        currentRoomsRef.current.forEach(roomId => {
          sendMessage({ type: 'system', payload: { action: 'join_room', roomId } });
        });

        // Send queued messages
        while (messageQueueRef.current.length > 0) {
          const message = messageQueueRef.current.shift();
          if (message) {
            sendMessage(message);
          }
        }

        // Update presence
        updatePresence('online');
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          handleMessage(message);
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };

      ws.onclose = (event) => {
        console.log('WebSocket disconnected:', event.code, event.reason);
        setIsConnected(false);
        setConnectionStatus('disconnected');
        
        // Clear heartbeat
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
          heartbeatIntervalRef.current = null;
        }

        // Attempt reconnection if enabled and not a manual close
        if (enableReconnect && event.code !== 1000 && reconnectAttemptsRef.current < reconnectAttempts) {
          setConnectionStatus('reconnecting');
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttemptsRef.current++;
            createWebSocket();
          }, reconnectInterval);
        } else if (reconnectAttemptsRef.current >= reconnectAttempts) {
          setConnectionStatus('error');
          setError('Failed to reconnect after multiple attempts');
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setConnectionStatus('error');
        setError('WebSocket connection error');
      };

    } catch (error) {
      console.error('Failed to create WebSocket:', error);
      setConnectionStatus('error');
      setError('Failed to create WebSocket connection');
    }
  }, [url, user, protocols, enableReconnect, reconnectAttempts, reconnectInterval, heartbeatInterval]);

  const handleMessage = useCallback((message: WebSocketMessage) => {
    switch (message.type) {
      case 'notification':
        handleNotification(message.payload);
        break;
      case 'data_update':
        handleDataUpdate(message.payload);
        break;
      case 'presence':
        handlePresenceUpdate(message.payload);
        break;
      case 'system':
        handleSystemMessage(message.payload);
        break;
      case 'chat':
        handleChatMessage(message.payload);
        break;
      default:
        console.log('Unknown message type:', message.type);
    }
  }, []);

  const handleNotification = useCallback((payload: any) => {
    const { title, message, type, priority } = payload;
    
    // Show toast notification
    if (type === 'success') {
      toast.success(message);
    } else if (type === 'error') {
      toast.error(message);
    } else if (type === 'warning') {
      toast(message, { icon: '⚠️' });
    } else {
      toast(message);
    }

    // Add to notification system
    addNotification({
      type: type || 'info',
      title,
      message,
      priority: priority || 'normal'
    });
  }, [addNotification]);

  const handleDataUpdate = useCallback((payload: any) => {
    const { entity, action, data } = payload;
    
    // Emit custom event for components to listen to
    const event = new CustomEvent('websocket_data_update', {
      detail: { entity, action, data }
    });
    window.dispatchEvent(event);
    
    console.log('Data update received:', payload);
  }, []);

  const handlePresenceUpdate = useCallback((payload: any) => {
    const { users } = payload;
    setOnlineUsers(users);
    
    // Emit presence update event
    const event = new CustomEvent('websocket_presence_update', {
      detail: { users }
    });
    window.dispatchEvent(event);
  }, []);

  const handleSystemMessage = useCallback((payload: any) => {
    const { action, data } = payload;
    
    switch (action) {
      case 'pong':
        // Heartbeat response
        break;
      case 'room_joined':
        console.log('Joined room:', data.roomId);
        break;
      case 'room_left':
        console.log('Left room:', data.roomId);
        break;
      case 'force_disconnect':
        disconnect();
        toast.info('You have been disconnected by the server');
        break;
      default:
        console.log('System message:', action, data);
    }
  }, []);

  const handleChatMessage = useCallback((payload: any) => {
    const { room, message, sender } = payload;
    
    // Emit chat message event
    const event = new CustomEvent('websocket_chat_message', {
      detail: { room, message, sender }
    });
    window.dispatchEvent(event);
    
    // Show notification if not in the same room
    if (!currentRoomsRef.current.has(room)) {
      toast(`${sender}: ${message}`, {
        duration: 5000,
        icon: '💬'
      });
    }
  }, []);

  const sendMessage = useCallback((message: Omit<WebSocketMessage, 'timestamp' | 'id'>) => {
    const fullMessage: WebSocketMessage = {
      ...message,
      timestamp: Date.now(),
      id: generateMessageId()
    };

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(fullMessage));
    } else {
      // Queue message for when connection is restored
      messageQueueRef.current.push(message);
    }
  }, [generateMessageId]);

  const joinRoom = useCallback((roomId: string) => {
    currentRoomsRef.current.add(roomId);
    sendMessage({
      type: 'system',
      payload: { action: 'join_room', roomId }
    });
  }, [sendMessage]);

  const leaveRoom = useCallback((roomId: string) => {
    currentRoomsRef.current.delete(roomId);
    sendMessage({
      type: 'system',
      payload: { action: 'leave_room', roomId }
    });
  }, [sendMessage]);

  const updatePresence = useCallback((status: PresenceData['status'], metadata?: Record<string, any>) => {
    sendMessage({
      type: 'presence',
      payload: { status, metadata }
    });
  }, [sendMessage]);

  const reconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
    }
    reconnectAttemptsRef.current = 0;
    createWebSocket();
  }, [createWebSocket]);

  const disconnect = useCallback(() => {
    enableReconnect = false; // Prevent auto-reconnect
    if (wsRef.current) {
      wsRef.current.close(1000, 'Manual disconnect');
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
    }
    setIsConnected(false);
    setConnectionStatus('disconnected');
  }, []);

  // Initialize connection
  useEffect(() => {
    if (user && url) {
      createWebSocket();
    }

    return () => {
      disconnect();
    };
  }, [user, url]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
      }
    };
  }, []);

  return {
    isConnected,
    connectionStatus,
    sendMessage,
    joinRoom,
    leaveRoom,
    updatePresence,
    onlineUsers,
    error,
    reconnect,
    disconnect
  };
};

// Hook for listening to WebSocket events
export const useWebSocketListener = (eventType: string, handler: (data: any) => void) => {
  useEffect(() => {
    const handleEvent = (event: CustomEvent) => {
      handler(event.detail);
    };

    window.addEventListener(`websocket_${eventType}`, handleEvent as EventListener);

    return () => {
      window.removeEventListener(`websocket_${eventType}`, handleEvent as EventListener);
    };
  }, [eventType, handler]);
};

// Hook for real-time data updates
export const useRealTimeData = <T>(entity: string, initialData: T[]) => {
  const [data, setData] = useState<T[]>(initialData);

  useWebSocketListener('data_update', (event: any) => {
    if (event.entity === entity) {
      switch (event.action) {
        case 'create':
          setData(prev => [...prev, event.data]);
          break;
        case 'update':
          setData(prev => prev.map(item => 
            item.id === event.data.id ? event.data : item
          ));
          break;
        case 'delete':
          setData(prev => prev.filter(item => item.id !== event.data.id));
          break;
        case 'bulk_update':
          setData(event.data);
          break;
      }
    }
  });

  return data;
};

// Hook for presence tracking
export const usePresence = () => {
  const [onlineUsers, setOnlineUsers] = useState<PresenceData[]>([]);

  useWebSocketListener('presence_update', (event: any) => {
    setOnlineUsers(event.users);
  });

  return onlineUsers;
};

// Hook for chat functionality
export const useChat = (roomId: string) => {
  const [messages, setMessages] = useState<any[]>([]);
  const { sendMessage, joinRoom, leaveRoom } = useWebSocket({
    url: 'ws://localhost:5000/ws'
  });

  useEffect(() => {
    joinRoom(roomId);
    return () => {
      leaveRoom(roomId);
    };
  }, [roomId, joinRoom, leaveRoom]);

  useWebSocketListener('chat_message', (event: any) => {
    if (event.room === roomId) {
      setMessages(prev => [...prev, event]);
    }
  });

  const sendMessageToRoom = useCallback((content: string) => {
    sendMessage({
      type: 'chat',
      payload: {
        room: roomId,
        message: content
      }
    });
  }, [sendMessage, roomId]);

  return {
    messages,
    sendMessage: sendMessageToRoom
  };
};

export default useWebSocket;
