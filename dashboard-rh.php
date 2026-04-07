<?php
/**
 * Plugin Name: Talent CRM Dashboard
 * Description: Panel colaborativo seguro con Permisos Reales de Administrador y Estatus Dinámicos.
 * Version: 2.6.0
 * Author: OSS Contributor
 */

if ( ! defined( 'ABSPATH' ) ) exit;

class Dashboard_RH_Plugin {
    
    public function __construct() {
        add_shortcode( 'dashboard_rh', array( $this, 'render_shortcode' ) );
        add_action( 'rest_api_init', array( $this, 'register_api_routes' ) );
    }

    // ==========================================
    // 2. SHORTCODE E INYECCIONES 
    // ==========================================
    public function render_shortcode() {
        $api_url = rest_url('dashboard-rh/v1'); // Solo la base para que detecte todos los endpoints
        $nonce = wp_create_nonce('wp_rest'); 
        $html_url = plugin_dir_url( __FILE__ ) . 'index.html?api=' . urlencode($api_url) . '&nonce=' . urlencode($nonce);
        return '<iframe src="' . esc_url($html_url) . '" style="width: 100%; height: 85vh; min-height: 800px; border: none; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);"></iframe>';
    }

    // ==========================================
    // 3. API REST NATIVA MULTI-PROPOSITO
    // ==========================================
    public function register_api_routes() {
        register_rest_route( 'dashboard-rh/v1', '/init', array(
            'methods' => 'GET',
            'callback' => array( $this, 'api_get_init' ),
            'permission_callback' => '__return_true'
        ));

        register_rest_route( 'dashboard-rh/v1', '/estatus', array(
            'methods' => 'POST',
            'callback' => array( $this, 'api_save_estatus' ),
            'permission_callback' => function() { return is_user_logged_in(); } // Nivel 1 seguridad
        ));

        register_rest_route( 'dashboard-rh/v1', '/candidatos', array(
            array(
                'methods' => 'GET',
                'callback' => array( $this, 'get_candidatos' ),
                'permission_callback' => '__return_true', 
            ),
            array(
                'methods' => 'POST',
                'callback' => array( $this, 'save_candidatos' ),
                'permission_callback' => function() { return is_user_logged_in(); },
            ),
        ));

        // Endpoint Roles UI desde Frontend JS
        register_rest_route( 'dashboard-rh/v1', '/roles', array(
            array(
                'methods' => 'GET',
                'callback' => function() { return rest_ensure_response(json_decode(get_option('dashboard_rh_permissions_config', '[]'))); },
                'permission_callback' => function() { return current_user_can('manage_options'); }
            ),
            array(
                'methods' => 'POST',
                'callback' => function(WP_REST_Request $request) { 
                    update_option('dashboard_rh_permissions_config', wp_json_encode($request->get_json_params())); 
                    return rest_ensure_response(['status'=>'ok']); 
                },
                'permission_callback' => function() { return current_user_can('manage_options'); }
            )
        ));
    }

    // -------------------------------------------------------------
    // Resuelve configuraciones dinámicas y perfiles al cargar pagina
    // -------------------------------------------------------------
    public function api_get_init() {
        $current_user = wp_get_current_user();
        $email = $current_user->exists() ? $current_user->user_email : '';
        $is_admin = current_user_can('manage_options');
        
        $config_raw = get_option('dashboard_rh_permissions_config', '[]');
        $rule_list = json_decode($config_raw, true);
        
        $my_perms = null;
        if (!$is_admin && is_array($rule_list)) {
            foreach($rule_list as $rule) {
                if(strtolower($rule['email']) === strtolower($email)) {
                    $my_perms = $rule; 
                    break;
                }
            }
        }

        $permisos_efectivos = array(
            'is_admin' => $is_admin,
            'email' => $email,
            'rules' => $my_perms // Null = No existe regla (Acceso Total por default a menos que el admin diga lo contrario)
        );

        $estatus_cat = get_option('dashboard_rh_estatus_cat', wp_json_encode(array(
            'primer_contacto' => array('label' => 'Primer Contacto', 'css' => 'pill-blue'),
            'en_entrevistas' => array('label' => 'En Entrevistas', 'css' => 'pill-yellow'),
            'visto_bueno' => array('label' => 'Visto Bueno', 'css' => 'pill-green'),
            'en_tramites' => array('label' => 'En Trámites', 'css' => 'pill-orange'),
            'completado' => array('label' => 'Completado', 'css' => 'pill-green'),
            'baja' => array('label' => 'Baja', 'css' => 'pill-red')
        )));

        return rest_ensure_response(array(
            'user' => $permisos_efectivos,
            'estatus' => json_decode($estatus_cat)
        ));
    }

    public function api_save_estatus(WP_REST_Request $request) {
        $params = $request->get_json_params();
        if(!isset($params['id']) || !isset($params['label'])) return new WP_Error('bad', 'Inválido', ['status'=>400]);
        
        $estatus_cat = json_decode(get_option('dashboard_rh_estatus_cat', '{}'), true);
        $estatus_cat[$params['id']] = array('label' => $params['label'], 'css' => $params['css']);
        
        update_option('dashboard_rh_estatus_cat', wp_json_encode($estatus_cat));
        return rest_ensure_response(array('status'=>'success'));
    }

    // -------------------------------------------------------------
    // Guardado y Extracción de Candidatos (Motor transaccional)
    // -------------------------------------------------------------
    public function get_candidatos() {
        $data = get_option('dashboard_rh_candidatos_data', '[]');
        return rest_ensure_response( json_decode( $data ) );
    }

    public function save_candidatos( WP_REST_Request $request ) {
        $params = $request->get_json_params();
        if ( $params === null ) return new WP_Error( 'bad', 'Mal formato' );
        update_option('dashboard_rh_candidatos_data', wp_json_encode( $params ), false );
        return rest_ensure_response( array( 'status' => 'ok' ) );
    }
}

new Dashboard_RH_Plugin();
