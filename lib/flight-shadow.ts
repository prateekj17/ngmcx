// No enrollment in any frozen prospective study.
export const shadowHorizons=[
  {horizon:"Intraday",required:"Entitled, sequenced trades and executable quotes"},
  {horizon:"Swing",required:"Independent prospective validation and reviewed execution evidence"},
  {horizon:"Positional",required:"Synchronized named-expiry Henry Hub and USD/INR"},
] as const;

export function shadowAbstentions(){
  return shadowHorizons.map(({horizon,required})=>({horizon,required,disposition:"UNOBSERVABLE" as const,
    qualified:false,sizing:null}));
}
