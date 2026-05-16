import { Server as SocketIOServer, Socket } from "socket.io";
import { Server as HTTPServer } from "http";
import { createLogger } from "winston";
import jwt from "jsonwebtoken";
import { AuthService } from "./auth.service";

interface AuthenticatedSocket extends Socket {
  userId: number;
  email: string;
  role: string;
}

interface RoomInfo {
  name: string;
  users: Set<string>;
  createdAt: Date;
  lastActivity: Date;
}

interface MessageData {
  type: string;
  data: any;
  room?: string;
  timestamp: Date;
}

export class WebSocketService {
  private io: SocketIOServer;
  private logger: createLogger.Logger;
  private authService: AuthService;
  private connectedUsers: Map<string, AuthenticatedSocket> = new Map();
  private rooms: Map<string, RoomInfo> = new Map();
  private messageHistory: Map<string, MessageData[]> = new Map();
  private maxHistorySize: number = 100;

  constructor(server: HTTPServer, authService: AuthService) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: ["http://localhost:5173", "http://localhost:3000"],
        methods: ["GET", "POST"],
        credentials: true,
      },
      transports: ["websocket", "polling"],
      pingTimeout: 60000,
      pingInterval: 25000,
    });

    this.authService = authService;
    this.logger = createLogger({
      level: "info",
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString(),
      },
    });

    this.setupMiddleware();
    this.setupEventHandlers();
    this.setupCleanupInterval();
  }

  private setupMiddleware(): void {
    // Authentication middleware
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token;

        if (!token) {
          return next(new Error("Authentication token required"));
        }

        // Verify JWT token
        const decoded = jwt.verify(
          token,
          process.env.JWT_SECRET || "default-secret",
        ) as any;

        // Verify user exists and is active
        const user = await this.authService.getUserById(decoded.userId);

        if (!user || !user.isActive) {
          return next(new Error("User not found or inactive"));
        }

        // Attach user info to socket
        (socket as AuthenticatedSocket).userId = user.id;
        (socket as AuthenticatedSocket).email = user.email;
        (socket as AuthenticatedSocket).role = user.role;

        this.logger.info("WebSocket user authenticated", {
          userId: user.id,
          email: user.email,
        });
        next();
      } catch (error) {
        this.logger.error("WebSocket authentication failed:", error);
        next(new Error("Authentication failed"));
      }
    });
  }

  private setupEventHandlers(): void {
    this.io.on("connection", (socket: AuthenticatedSocket) => {
      this.handleConnection(socket);
    });
  }

  private handleConnection(socket: AuthenticatedSocket): void {
    this.connectedUsers.set(socket.id, socket);

    this.logger.info("WebSocket client connected", {
      socketId: socket.id,
      userId: socket.userId,
      email: socket.email,
    });

    // Send welcome message
    socket.emit("connected", {
      message: "Connected to StageHub WebSocket",
      userId: socket.userId,
      timestamp: new Date(),
    });

    // Setup event handlers for this socket
    socket.on("join-room", (data) => this.handleJoinRoom(socket, data));
    socket.on("leave-room", (data) => this.handleLeaveRoom(socket, data));
    socket.on("send-message", (data) => this.handleSendMessage(socket, data));
    socket.on("get-room-users", (data) =>
      this.handleGetRoomUsers(socket, data),
    );
    socket.on("get-message-history", (data) =>
      this.handleGetMessageHistory(socket, data),
    );
    socket.on("typing", (data) => this.handleTyping(socket, data));
    socket.on("stop-typing", (data) => this.handleStopTyping(socket, data));
    socket.on("user-status", (data) => this.handleUserStatus(socket, data));

    // Handle disconnection
    socket.on("disconnect", (reason) => {
      this.handleDisconnection(socket, reason);
    });
  }

  private handleJoinRoom(
    socket: AuthenticatedSocket,
    data: { room: string },
  ): void {
    const { room } = data;

    if (!room || typeof room !== "string") {
      socket.emit("error", { message: "Invalid room name" });
      return;
    }

    // Join the room
    socket.join(room);

    // Update room info
    if (!this.rooms.has(room)) {
      this.rooms.set(room, {
        name: room,
        users: new Set(),
        createdAt: new Date(),
        lastActivity: new Date(),
      });
    }

    const roomInfo = this.rooms.get(room)!;
    roomInfo.users.add(socket.id);
    roomInfo.lastActivity = new Date();

    // Notify room users
    this.io.to(room).emit("user-joined", {
      userId: socket.userId,
      email: socket.email,
      room,
      timestamp: new Date(),
    });

    // Send current room users to the joining user
    const roomUsers = this.getRoomUsers(room);
    socket.emit("room-users", {
      room,
      users: roomUsers,
    });

    this.logger.info("User joined room", {
      socketId: socket.id,
      userId: socket.userId,
      room,
    });
  }

  private handleLeaveRoom(
    socket: AuthenticatedSocket,
    data: { room: string },
  ): void {
    const { room } = data;

    if (!room) {
      socket.emit("error", { message: "Invalid room name" });
      return;
    }

    socket.leave(room);

    // Update room info
    const roomInfo = this.rooms.get(room);
    if (roomInfo) {
      roomInfo.users.delete(socket.id);
      roomInfo.lastActivity = new Date();

      // Notify room users
      this.io.to(room).emit("user-left", {
        userId: socket.userId,
        email: socket.email,
        room,
        timestamp: new Date(),
      });

      // Clean up empty rooms
      if (roomInfo.users.size === 0) {
        this.rooms.delete(room);
        this.messageHistory.delete(room);
      }
    }

    this.logger.info("User left room", {
      socketId: socket.id,
      userId: socket.userId,
      room,
    });
  }

  private handleSendMessage(
    socket: AuthenticatedSocket,
    data: { room?: string; type: string; message: any },
  ): void {
    const { room, type, message } = data;

    const messageData: MessageData = {
      type: type || "message",
      data: message,
      room,
      timestamp: new Date(),
    };

    if (room) {
      // Send to specific room
      this.io.to(room).emit("message", {
        ...messageData,
        sender: {
          userId: socket.userId,
          email: socket.email,
        },
      });

      // Store message history
      this.storeMessage(room, messageData);
    } else {
      // Send to all connected users
      this.io.emit("message", {
        ...messageData,
        sender: {
          userId: socket.userId,
          email: socket.email,
        },
      });
    }

    this.logger.info("Message sent", {
      socketId: socket.id,
      userId: socket.userId,
      room,
      type,
    });
  }

  private handleGetRoomUsers(
    socket: AuthenticatedSocket,
    data: { room: string },
  ): void {
    const { room } = data;

    if (!room) {
      socket.emit("error", { message: "Invalid room name" });
      return;
    }

    const users = this.getRoomUsers(room);
    socket.emit("room-users", { room, users });
  }

  private handleGetMessageHistory(
    socket: AuthenticatedSocket,
    data: { room: string; limit?: number },
  ): void {
    const { room, limit = 50 } = data;

    if (!room) {
      socket.emit("error", { message: "Invalid room name" });
      return;
    }

    const history = this.messageHistory.get(room) || [];
    const recentHistory = history.slice(-limit);

    socket.emit("message-history", {
      room,
      messages: recentHistory,
      total: history.length,
    });
  }

  private handleTyping(
    socket: AuthenticatedSocket,
    data: { room: string },
  ): void {
    const { room } = data;

    if (room) {
      socket.to(room).emit("user-typing", {
        userId: socket.userId,
        email: socket.email,
        room,
        timestamp: new Date(),
      });
    }
  }

  private handleStopTyping(
    socket: AuthenticatedSocket,
    data: { room: string },
  ): void {
    const { room } = data;

    if (room) {
      socket.to(room).emit("user-stop-typing", {
        userId: socket.userId,
        email: socket.email,
        room,
        timestamp: new Date(),
      });
    }
  }

  private handleUserStatus(
    socket: AuthenticatedSocket,
    data: { status: string; metadata?: any },
  ): void {
    const { status, metadata } = data;

    // Broadcast user status to all connected users
    this.io.emit("user-status-update", {
      userId: socket.userId,
      email: socket.email,
      status,
      metadata,
      timestamp: new Date(),
    });

    this.logger.info("User status updated", { userId: socket.userId, status });
  }

  private handleDisconnection(
    socket: AuthenticatedSocket,
    reason: string,
  ): void {
    this.connectedUsers.delete(socket.id);

    // Remove user from all rooms
    for (const [roomName, roomInfo] of this.rooms.entries()) {
      if (roomInfo.users.has(socket.id)) {
        roomInfo.users.delete(socket.id);
        roomInfo.lastActivity = new Date();

        // Notify room users
        this.io.to(roomName).emit("user-left", {
          userId: socket.userId,
          email: socket.email,
          room: roomName,
          timestamp: new Date(),
        });

        // Clean up empty rooms
        if (roomInfo.users.size === 0) {
          this.rooms.delete(roomName);
          this.messageHistory.delete(roomName);
        }
      }
    }

    this.logger.info("WebSocket client disconnected", {
      socketId: socket.id,
      userId: socket.userId,
      reason,
    });
  }

  private storeMessage(room: string, messageData: MessageData): void {
    if (!this.messageHistory.has(room)) {
      this.messageHistory.set(room, []);
    }

    const history = this.messageHistory.get(room)!;
    history.push(messageData);

    // Limit history size
    if (history.length > this.maxHistorySize) {
      history.shift();
    }
  }

  private getRoomUsers(
    room: string,
  ): Array<{ userId: number; email: string; role: string }> {
    const roomInfo = this.rooms.get(room);
    if (!roomInfo) return [];

    const users: Array<{ userId: number; email: string; role: string }> = [];

    for (const socketId of roomInfo.users) {
      const socket = this.connectedUsers.get(socketId);
      if (socket) {
        users.push({
          userId: socket.userId,
          email: socket.email,
          role: socket.role,
        });
      }
    }

    return users;
  }

  private setupCleanupInterval(): void {
    // Clean up inactive rooms every 5 minutes
    setInterval(
      () => {
        const now = new Date();
        const inactiveThreshold = 30 * 60 * 1000; // 30 minutes

        for (const [roomName, roomInfo] of this.rooms.entries()) {
          if (
            now.getTime() - roomInfo.lastActivity.getTime() >
            inactiveThreshold
          ) {
            this.rooms.delete(roomName);
            this.messageHistory.delete(roomName);
            this.logger.info("Cleaned up inactive room", { room: roomName });
          }
        }
      },
      5 * 60 * 1000,
    );
  }

  // Public methods for external use
  public broadcastToAll(type: string, data: any): void {
    this.io.emit(type, {
      data,
      timestamp: new Date(),
      source: "server",
    });
  }

  public broadcastToRoom(room: string, type: string, data: any): void {
    this.io.to(room).emit(type, {
      data,
      room,
      timestamp: new Date(),
      source: "server",
    });
  }

  public broadcastToUser(userId: number, type: string, data: any): void {
    for (const [socketId, socket] of this.connectedUsers.entries()) {
      if (socket.userId === userId) {
        socket.emit(type, {
          data,
          timestamp: new Date(),
          source: "server",
        });
        break;
      }
    }
  }

  public getConnectedUsersCount(): number {
    return this.connectedUsers.size;
  }

  public getRoomsCount(): number {
    return this.rooms.size;
  }

  public getSystemStats(): {
    connectedUsers: number;
    rooms: number;
    totalMessages: number;
    uptime: number;
  } {
    const totalMessages = Array.from(this.messageHistory.values()).reduce(
      (total, history) => total + history.length,
      0,
    );

    return {
      connectedUsers: this.connectedUsers.size,
      rooms: this.rooms.size,
      totalMessages,
      uptime: process.uptime(),
    };
  }

  public close(): void {
    this.io.close();
    this.logger.info("WebSocket service closed");
  }
}

export default WebSocketService;
