use crate::core::db::{Database, Migration};
use std::sync::Arc;
use tauri::AppHandle;

#[derive(Clone, Debug)]
#[allow(dead_code)]
pub struct ModuleDescriptor {
    pub id: &'static str,
    pub capabilities: &'static [&'static str],
    pub windows: &'static [&'static str],
    pub events: &'static [&'static str],
}

pub trait AppModule: Send + Sync {
    fn descriptor(&self) -> ModuleDescriptor;

    fn migrations(&self) -> &'static [Migration] {
        &[]
    }

    fn init(&self, _app: &AppHandle, _db: &Database) -> Result<(), String> {
        Ok(())
    }

    fn shutdown(&self, _app: &AppHandle) -> Result<(), String> {
        Ok(())
    }
}

#[derive(Default)]
pub struct ModuleRegistry {
    modules: Vec<Arc<dyn AppModule>>,
}

impl ModuleRegistry {
    pub fn register(&mut self, module: Arc<dyn AppModule>) {
        let id = module.descriptor().id;
        assert!(
            !self.modules.iter().any(|item| item.descriptor().id == id),
            "duplicate module registration: {id}"
        );
        self.modules.push(module);
    }

    #[allow(dead_code)]
    pub fn descriptors(&self) -> Vec<ModuleDescriptor> {
        self.modules.iter().map(|m| m.descriptor()).collect()
    }

    pub fn apply_all_migrations(&self, db: &Database) -> Result<(), String> {
        for module in &self.modules {
            let desc = module.descriptor();
            let migrations = module.migrations();
            if !migrations.is_empty() {
                db.apply_migrations(desc.id, migrations)?;
            }
        }
        Ok(())
    }

    pub fn init_all(&self, app: &AppHandle, db: &Database) -> Result<(), String> {
        self.apply_all_migrations(db)?;
        for module in &self.modules {
            let id = module.descriptor().id;
            if let Err(error) = module.init(app, db) {
                tracing::error!(module = id, %error, "Module initialization failed");
                return Err(format!("模块 {id} 初始化失败：{error}"));
            }
        }
        Ok(())
    }

    pub fn shutdown_all(&self, app: &AppHandle) {
        for module in self.modules.iter().rev() {
            let id = module.descriptor().id;
            if let Err(error) = module.shutdown(app) {
                tracing::warn!(module = id, %error, "Module shutdown failed");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct DummyModule {
        id: &'static str,
        migrations: &'static [Migration],
    }

    impl AppModule for DummyModule {
        fn descriptor(&self) -> ModuleDescriptor {
            ModuleDescriptor {
                id: self.id,
                capabilities: &[],
                windows: &[],
                events: &[],
            }
        }

        fn migrations(&self) -> &'static [Migration] {
            self.migrations
        }
    }

    #[test]
    fn registry_applies_module_migrations_in_registration_order() {
        static M1: [Migration; 1] = [Migration {
            version: 1,
            sql: "CREATE TABLE mod_a (id INTEGER PRIMARY KEY);",
        }];
        static M2: [Migration; 1] = [Migration {
            version: 1,
            sql: "CREATE TABLE mod_b (id INTEGER PRIMARY KEY, a_id INTEGER REFERENCES mod_a(id));",
        }];
        let mut registry = ModuleRegistry::default();
        registry.register(Arc::new(DummyModule {
            id: "a",
            migrations: &M1,
        }));
        registry.register(Arc::new(DummyModule {
            id: "b",
            migrations: &M2,
        }));
        let db = Database::open_in_memory().unwrap();
        registry.apply_all_migrations(&db).unwrap();
        assert_eq!(registry.descriptors().len(), 2);
    }
}
