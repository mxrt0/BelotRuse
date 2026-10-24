import {
    HubConnection,
    HubConnectionState
} from "@microsoft/signalr";

export interface RoomChanged {
    roomCode: string;
    version: number;
}

export interface RoomSyncSnapshot {
    version: number;
    room: unknown;
    game: unknown | null;
    bidding: unknown | null;
    currentTrick: unknown | null;
    completedTricks: unknown[];
    announcements: unknown[];
    matchScore: unknown | null;
    lastDealScore: unknown | null;
}

export class RoomSynchronizer {
    private readonly connection: HubConnection;
    private readonly roomCode: string;
    private readonly onSnapshot: (
        snapshot: RoomSyncSnapshot
    ) => void;
    private readonly onError: (error: unknown) => void;
    private currentVersion = 0;
    private requestedVersion = 0;
    private forceRequested = false;
    private hasSnapshot = false;
    private syncing = false;
    private active = true;

    private readonly changedHandler = (
        update: RoomChanged
    ) => {
        if (update.roomCode !== this.roomCode) {
            return;
        }

        if (update.version <= this.currentVersion) {
            return;
        }

        this.requestedVersion = Math.max(
            this.requestedVersion,
            update.version
        );

        void this.synchronize();
    };

    constructor(
        connection: HubConnection,
        roomCode: string,
        onSnapshot: (
            snapshot: RoomSyncSnapshot
        ) => void,
        onError: (error: unknown) => void
    ) {
        this.connection = connection;
        this.roomCode = roomCode;
        this.onSnapshot = onSnapshot;
        this.onError = onError;
        connection.on("RoomChanged", this.changedHandler);
    }

    public initialize(): Promise<void> {
        return this.refresh();
    }

    public refresh(): Promise<void> {
        this.forceRequested = true;
        return this.synchronize();
    }

    private async synchronize(): Promise<void> {
        if (!this.active || this.syncing) {
            return;
        }

        this.syncing = true;

        try {
            while (
                this.active &&
                this.connection.state ===
                    HubConnectionState.Connected &&
                (this.forceRequested ||
                 this.currentVersion < this.requestedVersion)
            ) {
                this.forceRequested = false;

                const snapshot =
                    await this.connection.invoke<RoomSyncSnapshot>(
                        "SyncRoom"
                    );

                if (!this.active) {
                    return;
                }

                if (
                    !this.hasSnapshot ||
                    snapshot.version > this.currentVersion
                ) {
                    this.hasSnapshot = true;
                    this.currentVersion = snapshot.version;
                    this.onSnapshot(snapshot);
                }
            }
        } catch (error) {
            this.onError(error);
        } finally {
            this.syncing = false;
        }
    }

    public dispose(): void {
        this.active = false;
        this.connection.off(
            "RoomChanged",
            this.changedHandler
        );
    }
}