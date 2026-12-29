import type { StatisticsData } from "@/lib/results/public";
import type { Statistic } from "../league-data/tables";

const pct = (made:number,attempts:number) => attempts ? 100*made/attempts : null;

export function leaders(data:StatisticsData, players:boolean, category:string): Statistic[] {
  const entries = players ? data.players.map(({slug,displayName,totals:t})=>{
    const attempts: Record<string,number> = {
      "FG%":t.TwosAttempted+t.ThreesAttempted,
      "3P%":t.ThreesAttempted,
      "FT%":t.FreeThrowsAttempted,
    };
    const values: Record<string,number|null> = {
      Points:t.points, Rebounds:t.rebounds, Assists:t.Assists, Steals:t.Steals, Blocks:t.Blocks,
      "Box-score appearances":t.appearances,
      "Points per game":t.points/t.appearances,
      "Rebounds per game":t.rebounds/t.appearances,
      "Assists per game":t.Assists/t.appearances,
      "Offensive rebounds":t.OffensiveRebounds, "Defensive rebounds":t.DefensiveRebounds,
      Fouls:t.Fouls, "Assist / turnover ratio":t.Turnovers ? t.Assists/t.Turnovers : null,
      Turnovers:t.Turnovers, "Plus / Minus":t.PlusMinus,
      "FG%":pct(t.TwosMade+t.ThreesMade,attempts["FG%"]),
      "3P%":pct(t.ThreesMade,attempts["3P%"]), "FT%":pct(t.FreeThrowsMade,attempts["FT%"]),
    };
    return {id:slug, name:displayName, value:values[category], attempts:attempts[category],
      games:category.endsWith(" per game") || category in attempts ? t.appearances : undefined};
  }) : data.teams.map(({school,wins,losses,scored,allowed})=>{
    const values:Record<string,number|null> = {
      Wins:wins, Losses:losses, "Win Percentage":pct(wins,wins+losses),
      "Points For":scored,"Points Against":allowed,"Point Differential":scored-allowed,
    };
    return {id:school.slug,name:school.name,value:values[category]};
  });
  const sorted = entries.filter(row=>row.value != null || (players && category.endsWith("%")))
    .sort((a,b)=>(b.value ?? -Infinity)-(a.value ?? -Infinity) || a.name.localeCompare(b.name));
  let position = 0;
  return sorted.map((row,index)=>{
    if (row.value == null) return {...row,position:null,unit:"%"};
    if (sorted[index-1]?.value !== row.value) position=index+1;
    return {...row,position,value:Math.round(row.value*100)/100,unit:category.includes("%") || category==="Win Percentage" ? "%" : ""};
  });
}
