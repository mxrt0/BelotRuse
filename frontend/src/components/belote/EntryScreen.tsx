import GameEntry from "../GameEntry";
import type { PublicRoom } from "../../services/publicRooms";

/** The Belote start screen: name, then quick game, create a room, or join or watch by code. */
export default function EntryScreen({ onQuickMatch, ...props }: {
    name: string;
    onName: (name: string) => void;
    invitedCode: string | null;
    publicRooms: PublicRoom[] | null;
    disabled: boolean;
    busy: boolean;
    onQuickMatch: () => void;
    onCreate: (listing: { isPublic: boolean; name: string }) => void;
    onJoin: (code: string) => void;
    onWatch: (code: string) => void;
    createRequest?: number;
}) {
    return <GameEntry game="belote" title="Белот" rulesHref="#/belote/rules" onQuickMatch={onQuickMatch} {...props} />;
}
