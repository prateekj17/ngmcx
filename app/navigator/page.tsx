import Navigator from "@/components/PaperNavigator";

import {isSyntheticPreview} from "@/lib/research-preview";

export default function Page(){
  return <Navigator isolated={isSyntheticPreview()}/>;
}
