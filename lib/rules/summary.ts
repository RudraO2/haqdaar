import type { CaseFile, GeneratedDoc, Lang } from "@/lib/types";
import { rupees, t } from "./text";

/**
 * What a paper is for, in plain words. Offices need the forms in English or
 * Hindi, so this is how a family that reads another language knows what they
 * are about to sign.
 */
export function draftSummary(doc: Pick<GeneratedDoc, "id" | "kind">, file: CaseFile, lang: Lang): string {
  const amount = file.money ? rupees(file.money.net) : "";
  switch (doc.id) {
    case "form_i":
      return t(
        lang,
        `This is the claim form. It asks the government for ${amount}. It says who was hurt or died, where and when the accident happened, and which bank account gets the money. Check every name, date and number. Fill the empty lines by hand, then sign it.`,
        `यह दावे का फॉर्म है। इसमें सरकार से ${amount} माँगे गए हैं। इसमें लिखा है कि कौन घायल हुआ या किसकी मृत्यु हुई, दुर्घटना कहाँ और कब हुई, और पैसा किस बैंक खाते में आएगा। हर नाम, तारीख और नंबर जाँचें। खाली जगहें हाथ से भरें, फिर साइन करें।`,
      );
    case "form_iv":
      return t(
        lang,
        "This is a promise. If a court or an insurer later gives you money for the same accident, you will return the hit-and-run money. Sign it only if you agree.",
        "यह एक वचन है। अगर बाद में अदालत या बीमा कंपनी से इसी दुर्घटना का पैसा मिलता है, तो आप हिट एंड रन की राशि लौटा देंगे। सहमत हों तभी साइन करें।",
      );
    case "petition":
      return t(
        lang,
        "This is a draft of your case for the Motor Accident Claims Tribunal. It says what happened, which vehicle hit the person and what the injuries were. Take it to a lawyer or the legal aid office. The amount you claim is still empty, decide it with them.",
        "यह मोटर दुर्घटना दावा अधिकरण के लिए आपके केस का ड्राफ्ट है। इसमें लिखा है कि क्या हुआ, किस गाड़ी ने टक्कर मारी और क्या चोटें आईं। इसे वकील या विधिक सहायता कार्यालय ले जाएँ। माँगी जाने वाली राशि खाली है, उसे उनके साथ तय करें।",
      );
    case "cover_letter":
      return file.route === "mact"
        ? t(
            lang,
            "This letter tells the insurance company about the accident and asks for the policy number and claim number. It does not accept any settlement.",
            "यह पत्र बीमा कंपनी को दुर्घटना की जानकारी देता है और पॉलिसी नंबर व दावा नंबर माँगता है। यह किसी समझौते को स्वीकार नहीं करता।",
          )
        : t(
            lang,
            "This letter goes on top of your file at the claims office. It lists the papers you are giving and asks for a receipt with the date. Keep that receipt.",
            "यह पत्र दावा कार्यालय में आपकी फाइल के ऊपर लगता है। इसमें आपके दिए कागज़ों की सूची है और तारीख वाली रसीद माँगी गई है। वह रसीद संभालकर रखें।",
          );
    case "inform_office":
      return t(
        lang,
        "You already handed in a hit-and-run claim. This letter tells that office that the vehicle has now been found. Give it to them and keep a stamped copy.",
        "आप हिट एंड रन का दावा पहले ही जमा कर चुके हैं। यह पत्र उस कार्यालय को बताता है कि गाड़ी अब मिल गई है। इसे वहाँ दें और मुहर लगी कॉपी रखें।",
      );
    case "checklist":
      return t(
        lang,
        "This is a list of what to carry to the office. Take the originals and two copies of each paper.",
        "यह कार्यालय ले जाने वाली चीज़ों की सूची है। हर कागज़ की मूल प्रति और दो कॉपी ले जाएँ।",
      );
    case "same_person":
      return t(
        lang,
        "The name is written differently on two papers. This paper says that both names belong to the same person. Sign it only in front of a notary.",
        "दो कागज़ों पर नाम अलग लिखा है। यह कागज़ कहता है कि दोनों नाम एक ही व्यक्ति के हैं। इस पर केवल नोटरी के सामने साइन करें।",
      );
  }
  if (doc.id.startsWith("request_")) {
    return t(
      lang,
      "This letter asks the police or the hospital for a paper that is missing. Hand it in and ask them to stamp your copy.",
      "यह पत्र पुलिस या अस्पताल से वह कागज़ माँगता है जो बाकी है। इसे जमा करें और अपनी कॉपी पर मुहर लगवाएँ।",
    );
  }
  if (doc.id.startsWith("escalation:tribunal_follow_up")) {
    return t(
      lang,
      "This letter asks the tribunal for your case number and the next hearing date.",
      "यह पत्र अधिकरण से आपका केस नंबर और अगली सुनवाई की तारीख माँगता है।",
    );
  }
  return t(
    lang,
    "The office is late. This letter tells the senior office how many days late it is and asks for action. Give it by hand or by registered post, and keep a copy.",
    "कार्यालय ने देरी की है। यह पत्र बड़े अधिकारी को बताता है कि कितने दिन की देरी हुई और कार्रवाई की माँग करता है। इसे हाथ से या रजिस्टर्ड डाक से दें और एक कॉपी रखें।",
  );
}
