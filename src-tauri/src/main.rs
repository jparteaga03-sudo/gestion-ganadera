// Evita que se abra una consola junto a la app en Windows (versión final).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    gestion_ganadera_lib::run()
}
