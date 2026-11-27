/* Product feature keys from app/catalogue.py, with display labels. */

export const FEATURE_LABELS: Record<string, string> = {
  roadside: 'Roadside assistance',
  hire_car: 'Hire car',
  agreed_value: 'Agreed value',
  choice_of_repairer: 'Choice of repairer',
  ev_cover: 'EV cover',
  flood_cover: 'Flood cover',
  accidental_damage: 'Accidental damage',
  portable_contents: 'Portable contents',
};

export const FEATURE_SHORT: Record<string, string> = {
  roadside: 'Roadside',
  hire_car: 'Hire car',
  agreed_value: 'Agreed value',
  choice_of_repairer: 'Repairer',
  ev_cover: 'EV',
  flood_cover: 'Flood',
  accidental_damage: 'Accidental',
  portable_contents: 'Contents',
};

export const VERTICAL_FEATURES: Record<string, string[]> = {
  car: ['roadside', 'hire_car', 'agreed_value', 'choice_of_repairer', 'ev_cover'],
  home: ['flood_cover', 'accidental_damage', 'portable_contents'],
};

export const VERTICAL_LABELS: Record<string, string> = {
  car: 'Car insurance',
  home: 'Home and contents insurance',
};
