import GameEntry from "../GameEntry";
import type { PublicRoom } from "../../services/publicRooms";

/** The poker start screen: name, then create a room, or join or watch by code. */
export default function PokerEntry({ invitedCode = null, ...props }: {
    name: string;
    invitedCode?: string | null;
    onName: (name: string) => void;
    publicRooms: PublicRoom[] | null;
    disabled: boolean;
    busy?: boolean;
    onCreate: (listing: { isPublic: boolean; name: string }) => void;
    onJoin: (code: string) => void;
    onWatch: (code: string) => void;
    createRequest?: number;
}) {
    return <GameEntry game="poker" title="Покер" rulesHref="#/poker/rules" invitedCode={invitedCode} {...props} busy={props.busy ?? false} />;
}
