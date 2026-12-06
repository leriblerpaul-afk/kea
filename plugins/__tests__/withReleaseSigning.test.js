const { applySigning } = require('../withReleaseSigning');

const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}`;

describe('withReleaseSigning', () => {
  it('ajoute la config release et l’utilise pour le build release uniquement', () => {
    const out = applySigning(TEMPLATE);
    expect(out).toContain('storeFile file(KEA_STORE_FILE)');
    expect(out).toContain(
      "signingConfig project.hasProperty('KEA_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );
    // le build debug garde sa clé de debug
    expect(out).toMatch(/debug \{\s*signingConfig signingConfigs\.debug\s*\}/);
  });

  it('est idempotent', () => {
    const once = applySigning(TEMPLATE);
    expect(applySigning(once)).toBe(once);
  });

  it('échoue clairement si le modèle Gradle change', () => {
    expect(() => applySigning('android { }')).toThrow(/withReleaseSigning/);
  });
});
