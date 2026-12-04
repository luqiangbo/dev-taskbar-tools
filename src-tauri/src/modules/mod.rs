pub mod clipboard;
pub mod pin_groups;

use crate::core::module::ModuleRegistry;
use std::sync::Arc;

pub fn build_registry() -> ModuleRegistry {
    let mut registry = ModuleRegistry::default();
    registry.register(Arc::new(clipboard::ClipboardModule));
    registry.register(Arc::new(pin_groups::PinGroupsModule));
    registry
}
