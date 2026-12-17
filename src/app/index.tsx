import { View } from "react-native";
import { Backdrop } from "../components/Brand";
import { WhatsAppHelp } from "../components/WhatsAppHelp";
import { DEFAULT_LINK_BUTTONS, parseLinkButtons } from "../domain/linkButtons";
import { LinkPageBody } from "../features/LinkPage";
import { useSettings } from "../services/settings";

// What the event link and QR code open: the buttons the admin chose in Tampilan (Registrasi and E-Vote
// until then): pages of the site, and WhatsApp chats pinned to the bottom.
export default function Links() {
  const { settings } = useSettings();
  const buttons = parseLinkButtons(settings.link_buttons) ?? DEFAULT_LINK_BUTTONS;
  return (
    <>
      <Backdrop>
        <View style={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 48, paddingBottom: 104 }}>
          <View style={{ flexGrow: 1, width: "100%", maxWidth: 420, alignSelf: "center" }}>
            <LinkPageBody buttons={buttons} eventName={settings.event_name} />
          </View>
        </View>
      </Backdrop>
      <WhatsAppHelp />
    </>
  );
}
