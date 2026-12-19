import type { StatisticsData } from "@/lib/results/public";
import type { Statistic } from "../league-data/tables";

const pct = (made:number,attempts:number) => attempts ? 100*made/attempts : null;

export function leaders(data:StatisticsData, players:boolean, category:string): Statistic[] {
  const entries = players ? data.players.map(({slug,displayName,totals:t,regularAppearances})=>{
    const averageEligible=regularAppearances>=7 && t.appearances>0;
    const qualified=(made:number,attempts:number,minimum:number|null)=>minimum!==null && attempts>=minimum ? pct(made,attempts) : null;
    const values: Record<string,number|null> = {
      Points:t.points, Rebounds:t.rebounds, Assists:t.Assists, Steals:t.Steals, Blocks:t.Blocks,
      "Box-score appearances":t.appearances,
      "Points per game":averageEligible ? t.points/t.appearances : null,
      "Rebounds per game":averageEligible ? t.rebounds/t.appearances : null,
      "Assists per game":averageEligible ? t.Assists/t.appearances : null,
      "Offensive rebounds":t.OffensiveRebounds, "Defensive rebounds":t.DefensiveRebounds,
      Fouls:t.Fouls, "Assist / turnover ratio":t.Turnovers ? t.Assists/t.Turnovers : null,
      Turnovers:t.Turnovers, "Plus / Minus":t.PlusMinus,
      "FG%":qualified(t.TwosMade+t.ThreesMade,t.TwosAttempted+t.ThreesAttempted,data.thresholds.fg_attempts),
      "3P%":qualified(t.ThreesMade,t.ThreesAttempted,data.thresholds.three_attempts), "FT%":qualified(t.FreeThrowsMade,t.FreeThrowsAttempted,data.thresholds.ft_attempts),
    };
    return {id:slug, name:displayName, value:values[category]};
  }) : data.teams.map(({school,wins,losses,scored,allowed})=>{
    const values:Record<string,number|null> = {
      Wins:wins, Losses:losses, "Win Percentage":pct(wins,wins+losses),
      "Points For":scored,"Points Against":allowed,"Point Differential":scored-allowed,
    };
    return {id:school.slug,name:school.name,value:values[category]};
  });
  const sorted = entries.flatMap(row=>row.value == null ? [] : [{...row,value:row.value}])
    .sort((a,b)=>b.value-a.value || a.name.localeCompare(b.name));
  let position = 0;
  return sorted.map((row,index)=>{
    if (sorted[index-1]?.value !== row.value) position=index+1;
    return {...row,position,value:Math.round(row.value*100)/100,unit:category.includes("%") || category==="Win Percentage" ? "%" : ""};
  });
}
