/** Oyunun geçtiği yerler. Kimlikler kayıtta tutulduğu için değiştirilmemelidir. */
export const PLACE_LIST = [{ id: 'oda', name: 'Oda' }, { id: 'ofis', name: 'Ofis' }, { id: 'boks', name: 'Boks salonu' }, { id: 'sokak', name: 'Sokak' }, { id: 'foto', name: 'Kendi mekânım' }] as const;
export type PlaceId = (typeof PLACE_LIST)[number]['id'];

export const knownPlace = (id: unknown): PlaceId => PLACE_LIST.find((p) => p.id === id)?.id ?? 'oda';
